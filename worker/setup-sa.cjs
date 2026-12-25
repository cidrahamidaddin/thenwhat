/*
  Run once, on the computer where you're signed in to Firebase
  (`npx firebase login`). Makes the robot account the push server uses to
  read the database, and pipes its key straight to Cloudflare:

    node setup-sa.cjs | npx wrangler secret put FIREBASE_SA

  What it does, with your Firebase sign-in:
   1. creates the service account "thenwhat-push" (if it isn't there)
   2. gives it one role: Cloud Datastore User (read and write the
      database, nothing else: no sign-ins, no hosting, no billing)
   3. makes a key for it and prints it to stdout. Nothing is shown on
      screen and nothing is saved on this computer; the pipe hands it to
      wrangler.
*/
const lib = require('path').join(__dirname, '..', 'node_modules', 'firebase-tools', 'lib');
const { requireAuth } = require(`${lib}/requireAuth`);
const { getGlobalDefaultAccount } = require(`${lib}/auth`);
const { Client } = require(`${lib}/apiv2`);

const PROJECT = 'thenwhat-4305e';
const NAME = 'thenwhat-push';
const EMAIL = `${NAME}@${PROJECT}.iam.gserviceaccount.com`;
const say = (s) => process.stderr.write(`${s}\n`);

(async () => {
  await requireAuth({ ...getGlobalDefaultAccount() });
  const iam = new Client({ urlPrefix: 'https://iam.googleapis.com', auth: true, apiVersion: 'v1' });
  const crm = new Client({ urlPrefix: 'https://cloudresourcemanager.googleapis.com', auth: true, apiVersion: 'v1' });

  // 1. The account
  try {
    await iam.get(`/projects/${PROJECT}/serviceAccounts/${EMAIL}`);
    say('Service account already there.');
  } catch {
    await iam.post(`/projects/${PROJECT}/serviceAccounts`, {
      accountId: NAME, serviceAccount: { displayName: 'Then What? push server (Cloudflare)' },
    });
    say('Service account created.');
  }

  // 2. The role (read the project's permissions, add one line, save)
  const { body: policy } = await crm.post(`/projects/${PROJECT}:getIamPolicy`, { options: { requestedPolicyVersion: 3 } });
  const role = 'roles/datastore.user';
  const member = `serviceAccount:${EMAIL}`;
  let binding = (policy.bindings || []).find((b) => b.role === role && !b.condition);
  if (!binding?.members.includes(member)) {
    if (!binding) { binding = { role, members: [] }; policy.bindings = [...(policy.bindings || []), binding]; }
    binding.members.push(member);
    await crm.post(`/projects/${PROJECT}:setIamPolicy`, { policy });
    say('Role added: Cloud Datastore User.');
  } else {
    say('Role already there.');
  }

  // 3. The key, to stdout only
  const { body: key } = await iam.post(`/projects/${PROJECT}/serviceAccounts/${EMAIL}/keys`, {});
  process.stdout.write(Buffer.from(key.privateKeyData, 'base64').toString('utf8'));
  say('Key made and handed to wrangler.');
})().catch((err) => { say(`Failed: ${err.message}`); process.exit(1); });
