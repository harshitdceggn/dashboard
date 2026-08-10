import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { generateHistoricalBatch } from '../src/lib/transactionGenerator.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Demo users covering each RBAC role.
  const users = [
    { email: 'admin@payflow.dev', name: 'Ada Admin', role: 'ADMIN' as const, password: 'ChangeMe123!' },
    { email: 'ops@payflow.dev', name: 'Oscar Ops', role: 'OPS' as const, password: 'ChangeMe123!' },
    { email: 'viewer@payflow.dev', name: 'Vera Viewer', role: 'VIEWER' as const, password: 'ChangeMe123!' },
  ];

  for (const u of users) {
    const passwordHash = await argon2.hash(u.password);
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { email: u.email, name: u.name, role: u.role, passwordHash },
    });
  }
  console.log(`Seeded ${users.length} users. Default password for all: ChangeMe123!`);

  const existingCount = await prisma.transaction.count();
  if (existingCount > 0) {
    console.log(`Transactions table already has ${existingCount} rows, skipping historical backfill.`);
  } else {
    const batchSize = 5000;
    const generated = generateHistoricalBatch(7, 3000); // ~7 days, ~21k txns, matches prior mock scale
    console.log(`Inserting ${generated.length} historical transactions...`);

    for (let i = 0; i < generated.length; i += batchSize) {
      const chunk = generated.slice(i, i + batchSize);
      await prisma.transaction.createMany({
        data: chunk.map((t) => ({ ...t })),
        skipDuplicates: true,
      });
      console.log(`  inserted ${Math.min(i + batchSize, generated.length)}/${generated.length}`);
    }
  }

  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
