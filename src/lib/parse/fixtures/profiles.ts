import { normalizeProfile } from '../../profile';
import type { ProfileData } from '../../../store/useStore';

/** Five varied profiles; fixtures.test.ts renders each with a different template and parses it back. */
export const FIXTURE_PROFILES: { template: string; profile: ProfileData }[] = [
  {
    template: 'standard',
    profile: normalizeProfile({
      personalInfo: {
        name: 'Priya Raman', email: 'priya.raman@example.com', phone: '+1 415 555 0134', location: 'San Francisco, CA',
        linkedin: 'https://linkedin.com/in/priyaraman', github: 'https://github.com/priyaraman',
      },
      experience: [
        {
          company: 'Stripe', role: 'Senior Backend Engineer', startDate: '2021-03', endDate: '', current: true,
          bullets: [
            'Cut payout reconciliation time from 6 hours to 40 minutes by moving batch jobs to a streaming pipeline on Kafka.',
            'Led a 4-engineer team that shipped idempotent retries for the ledger API.',
            'Wrote the on-call runbook adopted across 3 payments teams.',
          ],
        },
        {
          company: 'Segment', role: 'Software Engineer', startDate: '2018-07', endDate: '2021-02',
          bullets: ['Built the event deduplication service handling 1B events per day.', 'Reduced p99 ingest latency by 45%.'],
        },
      ],
      education: [{ institution: 'University of Michigan', degree: 'B.S. Computer Science', startDate: '2014-09', endDate: '2018-05', cgpa: '3.8' }],
      projects: [{ name: 'Ledgerlite', description: 'Open source double-entry ledger for small teams.', technologies: ['Go', 'PostgreSQL'] }],
      skills: [
        { category: 'Languages', items: ['Go', 'TypeScript', 'Python'] },
        { category: 'Infrastructure', items: ['Kafka', 'Kubernetes', 'AWS'] },
      ],
    }),
  },
  {
    template: 'modern',
    profile: normalizeProfile({
      personalInfo: { name: 'Marcus Webb', email: 'marcus.webb@example.org', phone: '+44 20 7946 0958', location: 'London, UK', website: 'https://marcuswebb.dev' },
      experience: [
        {
          company: 'Monzo', role: 'Product Designer', startDate: '2020-01', endDate: '', current: true,
          bullets: ['Redesigned the savings onboarding flow, raising completion by 22%.', 'Ran 30 usability sessions per quarter with customers.'],
        },
      ],
      education: [{ institution: 'Royal College of Art', degree: 'Master of Design', startDate: '2017-09', endDate: '2019-06' }],
      projects: [{ name: 'Type Specimen Kit', description: 'Figma plugin that generates type specimen sheets.', technologies: ['Figma', 'TypeScript'] }],
      skills: [{ category: 'Design', items: ['Figma', 'Prototyping', 'User Research'] }],
    }),
  },
  {
    template: 'executive',
    profile: normalizeProfile({
      personalInfo: { name: 'Elena Torres', email: 'elena.torres@example.com', phone: '(312) 555-0187', location: 'Chicago, IL', linkedin: 'https://linkedin.com/in/elenatorres' },
      experience: [
        {
          company: 'Northwind Logistics', role: 'Director of Operations', startDate: '2019-04', endDate: '', current: true,
          bullets: ['Cut warehouse fulfilment cost by 18% across 6 sites.', 'Hired and managed a team of 45 operations staff.', 'Negotiated carrier contracts worth $12M per year.'],
        },
        {
          company: 'Contoso Retail', role: 'Operations Manager', startDate: '2015-02', endDate: '2019-03',
          bullets: ['Opened 3 regional distribution centres on schedule.', 'Introduced weekly KPI reviews for 12 store managers.'],
        },
        {
          company: 'Fabrikam', role: 'Operations Analyst', startDate: '2012-06', endDate: '2015-01',
          bullets: ['Built inventory forecasting models in Excel and SQL.', 'Reduced stockouts by 30% in the first year.'],
        },
      ],
      education: [{ institution: 'Northwestern University', degree: 'MBA', startDate: '2010-09', endDate: '2012-06' }],
      skills: [{ category: 'Operations', items: ['Supply Chain', 'Lean', 'Six Sigma'] }],
      miscellaneous: [{ type: 'Certification', title: 'Certified Supply Chain Professional', subtitle: 'APICS', date: '2016', description: '' }],
    }),
  },
  {
    template: 'compact',
    profile: normalizeProfile({
      personalInfo: { name: 'Aiko Tanaka', email: 'aiko.tanaka@example.net', phone: '+81 3 1234 5678', github: 'https://github.com/aikotanaka' },
      experience: [
        {
          company: 'Mercari', role: 'Machine Learning Engineer', startDate: '2022-04', endDate: '', current: true,
          bullets: ['Trained a listing price model that lifted sell-through by 9%.', 'Moved feature pipelines to Vertex AI, saving 200 hours per month.'],
        },
        {
          company: 'LINE', role: 'Data Scientist', startDate: '2019-04', endDate: '2022-03',
          bullets: ['Built churn prediction for 80M users.', 'Shipped an A/B testing dashboard used by 40 teams.', 'Published 2 internal papers on uplift modelling.'],
        },
      ],
      education: [{ institution: 'University of Tokyo', degree: 'Master of Science in Statistics', startDate: '2017-04', endDate: '2019-03' }],
      projects: [{ name: 'Kanji Lens', description: 'Mobile app that reads kanji from photos.', technologies: ['PyTorch', 'Swift'] }],
      skills: [
        { category: 'ML', items: ['PyTorch', 'scikit-learn', 'XGBoost'] },
        { category: 'Data', items: ['SQL', 'BigQuery', 'Spark'] },
      ],
    }),
  },
  {
    template: 'red-accent',
    profile: normalizeProfile({
      personalInfo: { name: 'Daniel Okafor', email: 'daniel.okafor@example.com', phone: '+234 803 555 0199', location: 'Lagos, Nigeria' },
      experience: [
        {
          company: 'Paystack', role: 'Frontend Developer', startDate: '2021-06', endDate: '', current: true,
          bullets: ['Rebuilt the merchant dashboard in React, cutting load time by 60%.', 'Wrote the design system used by 5 product teams.'],
        },
        {
          company: 'Andela', role: 'Software Developer', startDate: '2018-01', endDate: '2021-05',
          bullets: ['Delivered 8 client projects for US startups.', 'Mentored 12 junior developers.'],
        },
      ],
      education: [{ institution: 'University of Lagos', degree: 'Bachelor of Science in Computer Science', startDate: '2013-10', endDate: '2017-07' }],
      projects: [{ name: 'Naira Charts', description: 'Exchange rate tracker with daily alerts.', technologies: ['Svelte', 'Node.js'] }],
      skills: [{ category: 'Frontend', items: ['React', 'TypeScript', 'CSS'] }],
      miscellaneous: [{ type: 'Award', title: 'Hackathon Winner', subtitle: 'DevFest Lagos', date: '2019', description: '' }],
    }),
  },
];
