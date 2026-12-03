import { seedDatabase } from './seedData.ts';

const forceReset = process.argv.includes('--reset');
const result = seedDatabase(forceReset);
console.log(result.message);
