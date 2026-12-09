import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Schema } from 'mongoose';
import { hashPassword, verifyPassword } from '../crypto.js';
import { tenantIsolationPlugin } from '../tenantPlugin.js';

describe('DB Security & Tenant Isolation Guards', () => {
  it('hashes and verifies passwords with salted scrypt', async () => {
    const hash = await hashPassword('CorrectHorseBatteryStaple!');
    assert.ok(hash.startsWith('scrypt:'));
    assert.equal(await verifyPassword('CorrectHorseBatteryStaple!', hash), true);
    assert.equal(await verifyPassword('WrongPassword', hash), false);
  });

  it('rejects unscoped queries missing companyId on tenant-isolated models', async () => {
    interface TenantGuardDoc {
      companyId: mongoose.Types.ObjectId;
      name?: string;
    }
    const testSchema = new Schema<TenantGuardDoc>({
      companyId: { type: Schema.Types.ObjectId, required: true },
      name: String,
    });
    testSchema.plugin(tenantIsolationPlugin);
    const TestModel =
      (mongoose.models.TenantGuardTest as mongoose.Model<TenantGuardDoc> | undefined) ??
      mongoose.model<TenantGuardDoc>('TenantGuardTest', testSchema);

    await assert.rejects(
      async () => {
        await TestModel.find({ name: 'CEO Cabin' }).exec();
      },
      /TenantIsolationError/,
    );
  });
});
