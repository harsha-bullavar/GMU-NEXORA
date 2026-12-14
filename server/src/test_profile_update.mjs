import { requiredEnv } from './requiredEnv.js';
import { supabaseAdmin } from './supabaseClient.js';

async function run() {
  try {
    const email = requiredEnv('TEST_PROFILE_EMAIL');
    const password = requiredEnv('TEST_PROFILE_PASSWORD');
    const createRes = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      user_metadata: { full_name: 'Test User' },
    });

    const userId = createRes?.data?.user?.id || createRes?.data?.id || null;
    if (!userId) {
      console.error('Could not determine created user id');
      return;
    }

    const profile = {
      id: userId,
      full_name: 'Admin Created',
      email,
      phone: '111111',
      college_id: 'CID',
      role: 'Faculty',
      department: '',
      join_date: new Date().toISOString(),
    };

    console.log('Upserting profile for', userId);
    const { data, error } = await supabaseAdmin.from('profiles').upsert([profile], { onConflict: 'id' });
    if (error) {
      console.error('Upsert error:', error);
    } else {
      console.log('Upsert success:', data);
    }
  } catch (err) {
    console.error('Script error:', err.message);
    process.exitCode = 1;
  }
}

run();
