"""Saves each browser's stock, sales, ovens, batches and batch settings in Postgres.

A browser's data is its "workspace", named by a random UUID the browser makes
up. load() and save() move the whole workspace at once, in the shape the page uses.
"""
import os
from datetime import datetime, timezone

import psycopg

SCHEMA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "db", "schema.sql")
_tables_ready = False


def enabled():
    return bool(os.environ.get("DATABASE_URL"))


def _connect():
    """A connection, with the tables made the first time. Use it in a `with`: that commits and closes."""
    global _tables_ready
    conn = psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=5)
    if not _tables_ready:
        try:
            with open(SCHEMA) as f, conn.transaction():
                conn.execute("SELECT pg_advisory_xact_lock(724)")   # one worker at a time
                conn.execute(f.read())
        except BaseException:
            conn.close()
            raise
        _tables_ready = True
    return conn


def _to_ms(t):
    return round(t.timestamp() * 1000)


def _from_ms(ms):
    return datetime.fromtimestamp(_int(ms, 10**14) / 1000, timezone.utc)


def _int(value, limit=2**31 - 1):
    if type(value) is not int or abs(value) > limit:
        raise ValueError(f"not a whole number in range: {value!r}")
    return value


def _price(value):
    if type(value) not in (int, float) or not 0 <= value < 1e6:   # NaN fails this too
        raise ValueError(f"not a price: {value!r}")
    return value


def _text(value):
    if not isinstance(value, str) or "\0" in value or len(value) > 200:
        raise ValueError(f"not usable text: {value!r}")
    return value


def load(workspace):
    """The saved workspace, or None if this browser has never saved one."""
    with _connect() as conn:
        conn.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ   # all the tables as of one moment

        def rows(query):
            return conn.execute(query, (workspace,)).fetchall()

        if not rows("SELECT 1 FROM workspace WHERE id = %s"):
            return None
        settings = rows("SELECT product_name, mins, size FROM batch_setting WHERE workspace_id = %s")
        return {
            "on_hand": dict(rows("SELECT product_name, units FROM on_hand WHERE workspace_id = %s")),
            "batch_mins": {name: mins for name, mins, _ in settings},
            "batch_sizes": {name: size for name, _, size in settings},
            "ovens": [
                {"id": i, "name": name}
                for i, name in rows("SELECT id, name FROM oven WHERE workspace_id = %s ORDER BY id")
            ],
            "bakes": [
                {"id": i, "oven_id": oven, "name": name, "qty": qty, "start": _to_ms(start), "ready": _to_ms(ready)}
                for i, oven, name, qty, start, ready in rows(
                    "SELECT id, oven_id, product_name, qty, start_at, ready_at FROM bake WHERE workspace_id = %s ORDER BY id")
            ],
            "sales": [
                {"id": i, "name": name, "at": _to_ms(at), "qty": qty, "unit_price": float(price)}
                for i, name, at, qty, price in rows(
                    "SELECT id, product_name, sold_at, quantity, unit_price_eur FROM sale WHERE workspace_id = %s ORDER BY id")
            ],
        }


def save(workspace, state):
    """Replace the saved workspace with `state`, all or nothing.

    Raises ValueError if `state` is not something the tables accept.
    """
    try:
        settings = [
            (workspace, _text(n), _int(state["batch_mins"][n]), _int(state["batch_sizes"][n]))
            for n in state["batch_mins"]
        ]
        on_hand = [(workspace, _text(n), _int(units)) for n, units in state["on_hand"].items()]
        ovens = [(workspace, _int(o["id"]), _text(o["name"])) for o in state["ovens"]]
        bakes = [
            (workspace, _int(b["id"]), _int(b["oven_id"]), _text(b["name"]), _int(b["qty"]),
             _from_ms(b["start"]), _from_ms(b["ready"]))
            for b in state["bakes"]
        ]
        sales = [
            (workspace, _int(s["id"]), _text(s["name"]), _from_ms(s["at"]), _int(s["qty"]), _price(s["unit_price"]))
            for s in state["sales"]
        ]
    except (KeyError, TypeError, AttributeError, OverflowError, OSError, ValueError) as err:
        raise ValueError("the saved data is not in the expected shape") from err

    try:
        with _connect() as conn, conn.cursor() as cur:
            # Also makes a second save from the same browser wait for this one.
            cur.execute(
                "INSERT INTO workspace (id) VALUES (%s) ON CONFLICT (id) DO UPDATE SET saved_at = now()", (workspace,))
            for table in ("bake", "oven", "on_hand", "batch_setting", "sale"):
                cur.execute(f"DELETE FROM {table} WHERE workspace_id = %s", (workspace,))
            cur.executemany("INSERT INTO batch_setting (workspace_id, product_name, mins, size) VALUES (%s, %s, %s, %s)", settings)
            cur.executemany("INSERT INTO on_hand (workspace_id, product_name, units) VALUES (%s, %s, %s)", on_hand)
            cur.executemany("INSERT INTO oven (workspace_id, id, name) VALUES (%s, %s, %s)", ovens)
            cur.executemany(
                "INSERT INTO bake (workspace_id, id, oven_id, product_name, qty, start_at, ready_at) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s)", bakes)
            cur.executemany(
                "INSERT INTO sale (workspace_id, id, product_name, sold_at, quantity, unit_price_eur) "
                "VALUES (%s, %s, %s, %s, %s, %s)", sales)
    except (psycopg.DataError, psycopg.IntegrityError) as err:
        raise ValueError("the saved data has a value the database does not accept") from err
