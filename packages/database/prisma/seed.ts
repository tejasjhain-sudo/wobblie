import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_INTERESTS = [
  { name: 'Software Engineering', slug: 'software-engineering', category: 'Technology' },
  { name: 'Product Design', slug: 'product-design', category: 'Design' },
  { name: 'Startups & Founders', slug: 'startups-founders', category: 'Career' },
  { name: 'Mental Health', slug: 'mental-health', category: 'Wellbeing' },
  { name: 'Career Transitions', slug: 'career-transitions', category: 'Career' },
  { name: 'Writing & Essays', slug: 'writing-essays', category: 'Creative' },
  { name: 'Philosophy & Ethics', slug: 'philosophy-ethics', category: 'Ideas' },
  { name: 'Personal Finance', slug: 'personal-finance', category: 'Life' },
  { name: 'Remote Work', slug: 'remote-work', category: 'Work' },
  { name: 'Parenting & Family', slug: 'parenting-family', category: 'Life' },
];

const DEFAULT_COMMUNITIES = [
  {
    name: 'Builders & Makers',
    slug: 'builders-makers',
    description: 'Honest conversations about building products, shipping code, and navigating technical trade-offs.',
    topics: ['software-engineering', 'product-design', 'startups-founders'],
    rules: [
      'Share real experiences and concrete lessons.',
      'Critique ideas, never people.',
      'No self-promotion without context.',
    ],
  },
  {
    name: 'Quiet Reflections',
    slug: 'quiet-reflections',
    description: 'A thoughtful space for life transitions, burnout recovery, and personal clarity.',
    topics: ['mental-health', 'career-transitions', 'philosophy-ethics'],
    rules: [
      'Lead with empathy and respect.',
      'Respect anonymous posters and never speculate on identity.',
      'No unsolicited medical advice.',
    ],
  },
  {
    name: 'Independent Writers',
    slug: 'independent-writers',
    description: 'Discuss craft, essays, publishing, and developing an authentic voice.',
    topics: ['writing-essays', 'philosophy-ethics'],
    rules: [
      'Give constructive, specific feedback.',
      'Credit sources and inspirations.',
    ],
  },
];

async function main() {
  for (const interest of DEFAULT_INTERESTS) {
    await prisma.interest.upsert({
      where: { slug: interest.slug },
      update: interest,
      create: interest,
    });
  }

  for (const community of DEFAULT_COMMUNITIES) {
    await prisma.community.upsert({
      where: { slug: community.slug },
      update: community,
      create: community,
    });
  }

  console.log('Seeded interests and communities.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
