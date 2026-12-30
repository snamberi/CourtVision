import home from '../content/homeIntro.json';

/**
 * What Court Vision is, in words, at the foot of the first screen and of every main menu page. The home screen is the
 * page people (and search engines) land on, so it explains the game and links the guides and the Simulation Lab. The
 * same text stands in index.html until the game has loaded (vite.config.ts, homePage). Web only: the offline Windows
 * edition has no web pages to link to.
 */
export function MenuLearn() {
  return (
    <section className="menu-learn" aria-labelledby="menu-learn-title">
      <h2 id="menu-learn-title">{home.title}</h2>
      <p>{home.lead}</p>
      {home.sections.map(s => <div key={s.title} className="menu-learn-part">
        <h3>{s.title}</h3>
        {s.paragraphs?.map(p => <p key={p}>{p}</p>)}
        <ul>{s.links.map(l => <li key={l.path}><a href={`/${l.path}`}>{l.name}</a><span>{l.text}</span></li>)}</ul>
      </div>)}
      <p>{home.about}</p>
      <p className="menu-learn-more">{home.more.map((l, i) => <span key={l.path}>{i > 0 && ' · '}<a href={`/${l.path}`}>{l.name}</a></span>)}</p>
    </section>
  );
}
