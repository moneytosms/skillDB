/** Alias -> canonical form. Canonical forms are lowercase and listed in SKILLS. */
export const SYNONYMS: Record<string, string> = {
  js: 'javascript',
  ecmascript: 'javascript',
  es6: 'javascript',
  ts: 'typescript',
  k8s: 'kubernetes',
  kube: 'kubernetes',
  postgres: 'postgresql',
  psql: 'postgresql',
  node: 'node.js',
  nodejs: 'node.js',
  golang: 'go',
  ml: 'machine learning',
  'amazon web services': 'aws',
  'google cloud': 'gcp',
  'google cloud platform': 'gcp',
  azure: 'microsoft azure',
  'ci cd': 'ci/cd',
  cicd: 'ci/cd',
  'continuous integration': 'ci/cd',
  'continuous delivery': 'ci/cd',
  'continuous deployment': 'ci/cd',
  'react.js': 'react',
  reactjs: 'react',
  'vue.js': 'vue',
  vuejs: 'vue',
  angularjs: 'angular',
  'next.js': 'nextjs',
  'express.js': 'express',
  expressjs: 'express',
  'nest.js': 'nestjs',
  python3: 'python',
  cpp: 'c++',
  csharp: 'c#',
  dotnet: '.net',
  'asp.net': '.net',
  mongo: 'mongodb',
  'ms sql': 'sql server',
  mssql: 'sql server',
  ai: 'artificial intelligence',
  nlp: 'natural language processing',
  llm: 'llms',
  'large language models': 'llms',
  'rest api': 'rest',
  'rest apis': 'rest',
  restful: 'rest',
  'restful apis': 'rest',
  gql: 'graphql',
  'github actions': 'github actions',
  gha: 'github actions',
  'unit testing': 'testing',
  'unit tests': 'testing',
  'automated testing': 'testing',
  tdd: 'test-driven development',
  oop: 'object-oriented programming',
  'object oriented programming': 'object-oriented programming',
  ux: 'ux design',
  ui: 'ui design',
  sklearn: 'scikit-learn',
  'scikit learn': 'scikit-learn',
  'power bi': 'powerbi',
  'tailwind css': 'tailwind',
  tailwindcss: 'tailwind',
  scss: 'sass',
  'spring boot': 'spring',
  springboot: 'spring',
  rabbit: 'rabbitmq',
  'apache kafka': 'kafka',
  'apache spark': 'spark',
  pyspark: 'spark',
  'elastic search': 'elasticsearch',
  elastic: 'elasticsearch',
  'micro services': 'microservices',
  'micro-services': 'microservices',
  'data structures': 'data structures and algorithms',
  dsa: 'data structures and algorithms',
  algorithms: 'data structures and algorithms',
  'distributed system': 'distributed systems',
  'version control': 'git',
  objc: 'objective-c',
  'objective c': 'objective-c',
};

/** Common hard skills, tools and practices (canonical forms). */
export const SKILLS: string[] = [
  // languages
  'javascript', 'typescript', 'python', 'java', 'go', 'rust', 'c', 'c++', 'c#', 'ruby', 'php', 'kotlin', 'swift',
  'scala', 'r', 'sql', 'bash', 'shell', 'perl', 'haskell', 'elixir', 'dart', 'lua', 'matlab', 'objective-c',
  'html', 'css', 'sass', 'solidity',
  // frontend
  'react', 'vue', 'angular', 'svelte', 'nextjs', 'redux', 'tailwind', 'webpack', 'vite', 'jquery', 'react native',
  'flutter',
  // backend
  'node.js', 'express', 'nestjs', 'django', 'flask', 'fastapi', 'spring', 'rails', 'laravel', '.net', 'graphql',
  'rest', 'grpc', 'microservices', 'websockets',
  // data stores
  'postgresql', 'mysql', 'sqlite', 'mongodb', 'redis', 'elasticsearch', 'cassandra', 'dynamodb', 'sql server',
  'oracle', 'snowflake', 'bigquery', 'redshift', 'kafka', 'rabbitmq', 'spark', 'hadoop', 'airflow', 'dbt',
  // cloud and infra
  'aws', 'gcp', 'microsoft azure', 'docker', 'kubernetes', 'terraform', 'ansible', 'helm', 'linux', 'nginx',
  'serverless', 'lambda', 'ec2', 's3', 'cloudformation', 'prometheus', 'grafana', 'datadog', 'jenkins',
  'github actions', 'gitlab', 'ci/cd', 'devops', 'sre', 'observability',
  // data and ml
  'machine learning', 'deep learning', 'artificial intelligence', 'natural language processing',
  'computer vision', 'llms', 'pytorch', 'tensorflow', 'keras', 'scikit-learn', 'pandas', 'numpy', 'jupyter',
  'tableau', 'powerbi', 'excel', 'statistics', 'data analysis', 'data engineering', 'data modeling', 'etl',
  'a/b testing',
  // practices
  'git', 'agile', 'scrum', 'kanban', 'testing', 'test-driven development', 'jest', 'cypress', 'playwright',
  'selenium', 'object-oriented programming', 'data structures and algorithms', 'system design',
  'distributed systems', 'security', 'oauth', 'performance optimization', 'accessibility', 'seo',
  'ux design', 'ui design', 'figma', 'api design', 'code review', 'mobile development', 'ios', 'android',
  'embedded systems', 'networking', 'blockchain', 'jira', 'product management', 'project management',
];

/** Soft skills: matched separately and weighted low. */
export const SOFT_SKILLS: string[] = [
  'communication', 'leadership', 'teamwork', 'collaboration', 'problem solving', 'mentoring', 'ownership',
  'adaptability', 'stakeholder management', 'time management', 'critical thinking', 'attention to detail',
  'presentation', 'negotiation', 'creativity',
];

/** Lowercase, trimmed, alias resolved. Unknown terms come back lowercased. */
export function canonical(term: string): string {
  const t = term
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?)/-]+$/, '')
    .replace(/^[(]+/, '');
  return SYNONYMS[t] ?? t;
}

export const SKILL_SET = new Set(SKILLS);

/** Dictionary words that are also plain English (or single letters): only matched when written capitalised. */
export const CASE_SENSITIVE_SKILLS = new Set(['go', 'r', 'c', 'node', 'rust', 'swift', 'spring', 'express', 'rest', 'excel', 'shell', 'oracle', 'lambda', 'dart', 'lua']);
