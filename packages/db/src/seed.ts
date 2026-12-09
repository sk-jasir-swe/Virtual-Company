import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

const rootEnv = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnv)) dotenv.config({ path: rootEnv });
dotenv.config();
import { connectDB, disconnectDB } from './connection.js';
import { hashPassword } from './crypto.js';
import {
  CompanyModel,
  MembershipModel,
  RoomMessageModel,
  UserModel,
} from './models.js';
import { provisionCompanyWorkspace } from './provisionCompany.js';

const DEMO_PASSWORD = 'Password123!';

interface SeedMember {
  email: string;
  fullName: string;
  roleSlug: string;
  departmentName: string;
  jobTitle: string;
  defaultRoomSlug: string;
  bio: string;
}

const MERIDIAN_TEAM: SeedMember[] = [
  {
    email: 'cto@meridian.dev',
    fullName: 'Maya Lin',
    roleSlug: 'cto',
    departmentName: 'Executive',
    jobTitle: 'Chief Technology Officer',
    defaultRoomSlug: 'cto-cabin',
    bio: 'Systems architecture & engineering leadership.',
  },
  {
    email: 'dev1@meridian.dev',
    fullName: 'Rohan Verma',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Staff Backend Engineer',
    defaultRoomSlug: 'developer-room',
    bio: 'Realtime infrastructure, WebRTC, and MongoDB.',
  },
  {
    email: 'dev2@meridian.dev',
    fullName: 'Elena Rostova',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Senior Frontend Engineer',
    defaultRoomSlug: 'developer-room',
    bio: 'Design systems & spatial UI.',
  },
  {
    email: 'dev3@meridian.dev',
    fullName: 'Marcus Chen',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Platform Engineer',
    defaultRoomSlug: 'developer-room',
    bio: 'Observability, deployment, and SRE.',
  },
  {
    email: 'dev4@meridian.dev',
    fullName: 'Vikram Nair',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Full-Stack Engineer',
    defaultRoomSlug: 'developer-room',
    bio: 'Product velocity & API design.',
  },
  {
    email: 'design1@meridian.dev',
    fullName: 'Sana Kapoor',
    roleSlug: 'designer',
    departmentName: 'Design',
    jobTitle: 'Head of Product Design',
    defaultRoomSlug: 'designer-room',
    bio: 'Spatial craft and interaction systems.',
  },
  {
    email: 'design2@meridian.dev',
    fullName: 'Lucas Silva',
    roleSlug: 'designer',
    departmentName: 'Design',
    jobTitle: 'Brand & Visual Designer',
    defaultRoomSlug: 'designer-room',
    bio: 'Typography, editorial graphics, and icons.',
  },
  {
    email: 'hr@meridian.dev',
    fullName: 'Nadia Patel',
    roleSlug: 'hr-manager',
    departmentName: 'People & HR',
    jobTitle: 'Head of People Operations',
    defaultRoomSlug: 'hr-room',
    bio: 'Remote culture, hiring, and employee wellbeing.',
  },
  {
    email: 'marketing@meridian.dev',
    fullName: 'Chloe Brooks',
    roleSlug: 'marketing',
    departmentName: 'Marketing',
    jobTitle: 'Growth & Product Marketing Lead',
    defaultRoomSlug: 'marketing-room',
    bio: 'Launches, customer stories, and positioning.',
  },
];

async function runSeed() {
  await connectDB();

  const existing = await CompanyModel.findOne({ slug: 'meridian-labs' });
  if (existing) {
    console.log('Seed skipped: "meridian-labs" already exists.');
    await disconnectDB();
    return;
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // Company 1: Meridian Labs (10 remote employees)
  const ceoUser = await UserModel.create({
    email: 'ceo@meridian.dev',
    passwordHash,
    fullName: 'Aarav Mehta',
    timezone: 'Asia/Kolkata',
    emailVerifiedAt: new Date(),
  });

  const meridian = await provisionCompanyWorkspace({
    companyName: 'Meridian Labs',
    companySlug: 'meridian-labs',
    ownerUserId: ceoUser._id,
    ownerJobTitle: 'Founder & CEO',
  });

  const memberIdsByEmail = new Map<string, string>();
  memberIdsByEmail.set(ceoUser.email, meridian.ownerMembership._id.toString());

  for (const item of MERIDIAN_TEAM) {
    const user = await UserModel.create({
      email: item.email,
      passwordHash,
      fullName: item.fullName,
      timezone: 'Asia/Kolkata',
      emailVerifiedAt: new Date(),
    });
    const role = meridian.rolesBySlug.get(item.roleSlug);
    const deptId = meridian.departmentsByName.get(item.departmentName) ?? null;
    const room = meridian.roomsBySlug.get(item.defaultRoomSlug) ?? null;

    if (!role) continue;
    const membership = await MembershipModel.create({
      companyId: meridian.company._id,
      userId: user._id,
      roleId: role._id,
      departmentId: deptId,
      jobTitle: item.jobTitle,
      bio: item.bio,
      defaultRoomId: room?._id ?? null,
      statusState: 'ACTIVE',
    });
    memberIdsByEmail.set(item.email, membership._id.toString());
  }

  // Seed starter room chat messages in MongoDB
  const devRoom = meridian.roomsBySlug.get('developer-room');
  const commonRoom = meridian.roomsBySlug.get('common-room');
  const dev1Id = memberIdsByEmail.get('dev1@meridian.dev');
  const dev2Id = memberIdsByEmail.get('dev2@meridian.dev');
  const ceoId = memberIdsByEmail.get('ceo@meridian.dev');

  if (devRoom && dev1Id && dev2Id) {
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await RoomMessageModel.insertMany([
      {
        companyId: meridian.company._id,
        roomId: devRoom._id,
        senderMembershipId: dev1Id,
        senderSnapshot: { fullName: 'Rohan Verma', avatarUrl: null, roleName: 'Developer' },
        type: 'TEXT',
        content: 'Morning team — deployment pipeline is green. Hopping on mic here while reviewing PR #142.',
        expiresAt,
      },
      {
        companyId: meridian.company._id,
        roomId: devRoom._id,
        senderMembershipId: dev2Id,
        senderSnapshot: { fullName: 'Elena Rostova', avatarUrl: null, roleName: 'Developer' },
        type: 'TEXT',
        content: 'Nice! I will knock on Maya in CTO Cabin right after standup to finalize the WebRTC token TTL.',
        expiresAt,
      },
    ]);
  }

  if (commonRoom && ceoId) {
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    await RoomMessageModel.create({
      companyId: meridian.company._id,
      roomId: commonRoom._id,
      senderMembershipId: ceoId,
      senderSnapshot: { fullName: 'Aarav Mehta', avatarUrl: null, roleName: 'CEO / Founder' },
      type: 'TEXT',
      content: 'Welcome to Meridian Labs virtual floor. Grab coffee in the Canteen at 1 PM if you are free.',
      expiresAt,
    });
  }

  // Company 2: Isolated second tenant (Northstar Studio) for multi-tenant verification
  const northstarFounder = await UserModel.create({
    email: 'founder@northstar.dev',
    passwordHash,
    fullName: 'Claire Bennett',
    timezone: 'America/New_York',
    emailVerifiedAt: new Date(),
  });

  await provisionCompanyWorkspace({
    companyName: 'Northstar Studio',
    companySlug: 'northstar-studio',
    ownerUserId: northstarFounder._id,
    ownerJobTitle: 'Managing Director',
  });

  console.log('\nSeeded Virtual Office SaaS successfully!');
  console.log('----------------------------------------');
  console.log('Company 1: Meridian Labs (slug: meridian-labs) — 10 employees');
  console.log('  CEO:       ceo@meridian.dev       / Password123!');
  console.log('  CTO:       cto@meridian.dev       / Password123!');
  console.log('  Developer: dev1@meridian.dev      / Password123!');
  console.log('  Designer:  design1@meridian.dev   / Password123!');
  console.log('  HR:        hr@meridian.dev        / Password123!');
  console.log('Company 2: Northstar Studio (slug: northstar-studio) — isolated tenant');
  console.log('  Founder:   founder@northstar.dev  / Password123!');
  console.log('----------------------------------------\n');

  await disconnectDB();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
