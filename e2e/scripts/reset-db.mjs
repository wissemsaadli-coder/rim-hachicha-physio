// Drops the end-to-end database so every run starts from an empty clinic.
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
const name = uri ? new URL(uri).pathname.slice(1) : '';
if (!name.endsWith('-e2e')) {
  console.error(`Refusing to drop "${name}": the e2e database name must end with "-e2e".`);
  process.exit(1);
}
await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
await mongoose.connection.dropDatabase();
await mongoose.disconnect();
console.log(`Dropped ${name}`);
