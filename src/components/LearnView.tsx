import { GLOSSARY } from '../ui/glossary';

export function LearnView() {
  return (
    <div>
      <p className="lede">
        The ideas this simulator models, in plain English. Hover any dotted-underlined term elsewhere in the app to see these inline.
      </p>
      <dl className="glossary">
        {Object.entries(GLOSSARY).map(([k, g]) => (
          <div key={k} className="glossary-item">
            <dt>{g.term}</dt>
            <dd>{g.text}</dd>
          </div>
        ))}
      </dl>
      <h3>What this model simplifies</h3>
      <ul className="muted">
        <li>The option pool is treated as fully granted at exit, and strike prices are ignored.</li>
        <li>SAFEs are post-money SAFEs and convert into the same preferred terms as the round they convert in.</li>
        <li>
          A SAFE that hasn't converted by the exit gets back the greater of its investment or its value at the cap. It is paid on par with
          preferred stock (as in the YC SAFE), so under a stacked preference it shares the most senior tier.
        </li>
        <li>Each investor decides on its own whether to convert. In reality a series often votes as a block.</li>
        <li>No debt, transaction fees, participation caps, anti-dilution adjustments or vesting.</li>
      </ul>
      <p className="muted small">This is an educational tool, not legal, tax or investment advice.</p>
    </div>
  );
}
