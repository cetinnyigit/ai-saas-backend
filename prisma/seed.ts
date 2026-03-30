import { PrismaClient, Plan } from '../generated/prisma';

const prisma = new PrismaClient();

async function main() {
  // Seed plan limits
  await prisma.planLimit.upsert({
    where: { plan: Plan.FREE },
    update: {},
    create: {
      plan: Plan.FREE,
      dailyTextRequests: 10,
      dailyImageRequests: 3,
      maxTokensPerRequest: 1000,
      imageResolution: '512x512',
    },
  });

  await prisma.planLimit.upsert({
    where: { plan: Plan.PREMIUM },
    update: {},
    create: {
      plan: Plan.PREMIUM,
      dailyTextRequests: 100,
      dailyImageRequests: 30,
      maxTokensPerRequest: 4000,
      imageResolution: '1024x1024',
    },
  });

  console.log('Seed completed: plan limits created');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
