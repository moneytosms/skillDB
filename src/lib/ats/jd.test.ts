import { describe, expect, it } from 'vitest';
import { degreeLevels, extractJdTerms, findSoftSkills, findTerms } from './jd';
import { canonical } from './synonyms';
import { REQUIRED_WEIGHT } from './weights';

const termOf = (jd: string, t: string) => extractJdTerms(jd).terms.find((x) => x.term === t);

describe('canonical', () => {
  it('maps aliases to one form', () => {
    expect(canonical('K8s')).toBe('kubernetes');
    expect(canonical('Postgres')).toBe('postgresql');
    expect(canonical('golang')).toBe('go');
    expect(canonical('React.js')).toBe('react');
    expect(canonical('Amazon Web Services')).toBe('aws');
    expect(canonical('JS')).toBe('javascript');
  });

  it('lowercases unknown terms and strips trailing punctuation', () => {
    expect(canonical('  Svelte, ')).toBe('svelte');
    expect(canonical('Foo')).toBe('foo');
  });
});

describe('findTerms', () => {
  it('matches 1-3 grams, longest first', () => {
    expect(findTerms('Experience with machine learning and Amazon Web Services')).toEqual(['machine learning', 'aws']);
  });

  it('keeps symbols in tech names', () => {
    expect(findTerms('C++, C# and Node.js on .NET')).toEqual(['c++', 'c#', 'node.js', '.net']);
  });

  it('picks capitalised tech-looking tokens outside the dictionary', () => {
    expect(findTerms('We use Pulumi rarely but ClickHouse and SOAP daily')).toEqual(['clickhouse', 'soap']);
  });

  it('ignores plain-English words unless capitalised', () => {
    expect(findTerms('you will go far and rest well')).toEqual([]);
    expect(findTerms('Written in Go and Rust')).toEqual(['go', 'rust']);
  });

  it('splits slash lists but keeps ci/cd', () => {
    expect(findTerms('React/Redux with CI/CD')).toEqual(['react', 'redux', 'ci/cd']);
  });
});

describe('extractJdTerms', () => {
  it('weights terms by frequency', () => {
    const t = termOf('We use Python daily.\nPython services talk to Redis.', 'python');
    expect(t).toEqual({ term: 'python', weight: 2, required: false });
  });

  it('counts terms under a Requirements header REQUIRED_WEIGHT times', () => {
    const jd = 'About the role\nYou will use Docker.\n\nRequirements:\n- Kubernetes\n\nNice to have\n- Terraform';
    expect(termOf(jd, 'kubernetes')).toEqual({ term: 'kubernetes', weight: REQUIRED_WEIGHT, required: true });
    expect(termOf(jd, 'docker')?.required).toBe(false);
    expect(termOf(jd, 'terraform')).toEqual({ term: 'terraform', weight: 1, required: false });
  });

  it('reads text after a header colon and inline "must have"', () => {
    expect(termOf('Must have: GraphQL', 'graphql')?.required).toBe(true);
    expect(termOf('Kafka experience is a must', 'kafka')?.required).toBe(true);
  });

  it('merges synonyms into one canonical term', () => {
    const { terms } = extractJdTerms('k8s clusters. Kubernetes operators.');
    expect(terms).toEqual([{ term: 'kubernetes', weight: 2, required: false }]);
  });

  it('sorts by weight then name', () => {
    const { terms } = extractJdTerms('Redis, AWS, Redis');
    expect(terms.map((t) => t.term)).toEqual(['redis', 'aws']);
  });

  it('finds the job title from a label or the first lines', () => {
    expect(extractJdTerms('Title: Backend Engineer\nWe build things').title).toBe('Backend Engineer');
    expect(extractJdTerms('Senior Data Analyst\nAcme is hiring').title).toBe('Senior Data Analyst');
    expect(extractJdTerms('Acme is hiring people who like to build').title).toBeUndefined();
  });

  it('takes the lowest degree level named as the requirement', () => {
    expect(extractJdTerms("Bachelor's degree required, Master's preferred").degree).toBe('bachelor');
    expect(extractJdTerms('PhD in physics').degree).toBe('phd');
    expect(extractJdTerms('No degree needed').degree).toBeUndefined();
  });

  it('returns no terms for empty text', () => {
    expect(extractJdTerms('')).toEqual({ terms: [] });
  });
});

describe('degreeLevels / findSoftSkills', () => {
  it('reads abbreviations and full names', () => {
    expect(degreeLevels('B.Tech in Computer Science')).toEqual(['bachelor']);
    expect(degreeLevels('MS Computer Science')).toEqual(['master']);
    expect(degreeLevels('Bachelor of Arts')).toEqual(['bachelor']);
  });

  it('finds soft skills by stem', () => {
    expect(findSoftSkills('Strong communicator who mentors juniors and collaborates')).toEqual(['communication', 'collaboration', 'mentoring']);
  });
});
