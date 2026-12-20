import baguette from './pastries/baguette.webp'
import croissant from './pastries/croissant.webp'
import croissantChocolate from './pastries/croissant-chocolate.webp'
import croissantSugar from './pastries/croissant-sugar.webp'
import loaf from './pastries/loaf.webp'
import tartBerry from './pastries/tart-berry.webp'
import tartBlueberry from './pastries/tart-blueberry.webp'
import tartStrawberry from './pastries/tart-strawberry.webp'

// Around the first screen; App.css places each one. Decorative, so alt is empty.
const AROUND = { croissant, baguette, strawberry: tartStrawberry, berry: tartBerry, loaf, chocolate: croissantChocolate }

// The landing page: the way in first, then what Mise does. "Try now" sets the
// #app hash, which main.jsx reads to show the app.
const STEPS = [
  { title: 'See what to bake', text: 'Mise forecasts each product from the weekday, season, weather, holidays and recent sales.' },
  { title: 'Count what you have', text: 'Enter what is already on hand and it comes off the amount to bake.' },
  { title: 'Start on time', text: 'Each product shows when its next batch needs to start.' },
]

// returning: back from the app, so the pastries slide in with that transition instead of popping in.
export default function Landing({ returning }) {
  return (
    <main className={`landing${returning ? ' returning' : ''}`}>
      <section className="landing-hero">
        {Object.entries(AROUND).map(([name, src]) => (
          <img key={name} className={`pastry pastry-${name}`} src={src} alt="" />
        ))}

        <div className="landing-top">
          <p className="landing-name">MISE</p>
          <h1><span>Know what </span><span>to bake today</span></h1>
        </div>
        <a className="landing-cta" href="#app">Try now</a>
        <a className="landing-more" href="#how">How it works</a>
      </section>

      <section className="landing-section" id="how">
        <h2>How it works</h2>
        <ol className="landing-steps">
          {STEPS.map(({ title, text }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section">
        <h2>Your morning at a glance</h2>
        <figure className="landing-example">
          <img className="landing-example-pastry" src={baguette} alt="" />
          <div className="landing-example-name">Traditional Baguette</div>
          <dl>
            <div><dt>To bake</dt><dd>232</dd></div>
            <div><dt>On hand</dt><dd>0</dd></div>
            <div><dt>Start</dt><dd>05:34</dd></div>
          </dl>
          <figcaption>Example from a Sunday plan</figcaption>
        </figure>
      </section>

      <section className="landing-section landing-end">
        <div className="landing-end-pastries">
          <img src={croissantSugar} alt="" />
          <img src={tartBlueberry} alt="" />
        </div>
        <h2>Plan today’s bake</h2>
        <a className="landing-cta" href="#app">Try now</a>
        <p className="landing-note">Forecasts are built on 21 months of real bakery sales.</p>
      </section>
    </main>
  )
}
