
const cfg = window.MAATRAM_CONFIG || {};
const supabaseReady = !!(
  cfg.SUPABASE_URL &&
  cfg.SUPABASE_ANON_KEY &&
  !cfg.DEMO_MODE
);

let sb = null;

if (supabaseReady) {
  const { createClient } = await import(
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
  );
  sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
}

const $ = id => document.getElementById(id);

let role = 'student';
let mode = 'signup';

const rolePicker = $('rolePicker');
const authPanel = $('authPanel');
const signupFields = $('signupFields');
const authMessage = $('authMessage');

function message(t, good = false) {
  authMessage.textContent = t;
  authMessage.style.background = good ? '#e7f6df' : '#fff2c8';
}

function renderFields() {
  if (role === 'student') {
    signupFields.innerHTML = `
      <label class="field">
        Full name
        <input id="fullName" required autocomplete="name" placeholder="Your full name">
      </label>

      <label class="field">
        Registration number
        <input id="regNo" required placeholder="College registration number">
      </label>

      <label class="field">
        Maatram ID
        <input id="maatramId" placeholder="If already assigned">
      </label>

      <label class="field">
        College
        <input id="college" required placeholder="Your college">
      </label>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label class="field">
          Department
          <input id="department" required placeholder="Department">
        </label>

        <label class="field">
          Academic year
          <select id="academicYear" required>
            <option value="">Select</option>
            <option>1st Year</option>
            <option>2nd Year</option>
            <option>3rd Year</option>
            <option>4th Year</option>
          </select>
        </label>
      </div>

      <label class="field">
        Zone
        <select id="zone" required>
          <option value="">Select zone</option>
          <option>Zone I</option>
          <option>Zone II</option>
          <option>Zone III</option>
        </select>
      </label>

      <label class="field">
        Phone number
        <input id="phone" type="tel" required placeholder="Phone number">
      </label>
    `;

  } else if (role === 'alumni') {
    signupFields.innerHTML = `
      <label class="field">
        Full name
        <input id="fullName" required autocomplete="name" placeholder="Your full name">
      </label>

      <label class="field">
        Maatram ID
        <input id="maatramId" placeholder="If already assigned">
      </label>

      <label class="field">
        Zone
        <select id="zone" required>
          <option value="">Select zone</option>
          <option>Zone I</option>
          <option>Zone II</option>
          <option>Zone III</option>
        </select>
      </label>

      <label class="field">
        Phone number
        <input id="phone" type="tel" required placeholder="Phone number">
      </label>
    `;

  } else {
    signupFields.innerHTML = '';
  }
}

function setMode(next) {
  mode = next;

  $('signupTab').classList.toggle('active', mode === 'signup');
  $('loginTab').classList.toggle('active', mode === 'login');

  $('signupFields').classList.toggle('hidden', mode === 'login');

  $('authTitle').textContent =
    mode === 'signup' ? 'Create your account' : 'Welcome back';

  $('submitAuth').textContent =
    mode === 'signup' ? 'Create account →' : 'Log in →';

  $('forgotPassword').classList.toggle('hidden', mode === 'signup');

  if (role === 'office') {
    $('signupTab').classList.add('hidden');
    $('loginTab').classList.add('hidden');

    mode = 'login';

    $('signupFields').classList.add('hidden');
    $('authTitle').textContent = 'Office Team login';
    $('submitAuth').textContent = 'Log in →';
    $('forgotPassword').classList.remove('hidden');
  }
}

document.querySelectorAll('[data-role]').forEach(btn => {
  btn.addEventListener('click', () => {
    role = btn.dataset.role;

    rolePicker.classList.add('hidden');
    authPanel.classList.remove('hidden');

    $('authEyebrow').textContent =
      role === 'office'
        ? 'Authorised Office Team'
        : `${role[0].toUpperCase() + role.slice(1)} account`;

    renderFields();
    setMode('signup');

    message(
      role === 'office'
        ? 'Log in using your personal email address.'
        : 'Create your account using your own details.'
    );
  });
});

$('signupTab').addEventListener('click', () => setMode('signup'));
$('loginTab').addEventListener('click', () => setMode('login'));

$('backRoles').addEventListener('click', () => {
  authPanel.classList.add('hidden');
  rolePicker.classList.remove('hidden');
});

$('togglePassword').addEventListener('click', () => {
  const p = $('password');

  p.type = p.type === 'password' ? 'text' : 'password';

  $('togglePassword').textContent =
    p.type === 'password' ? '◉' : '◎';
});

$('forgotPassword').addEventListener('click', async () => {
  const email = $('email').value.trim();

  if (!email) {
    return message('Enter your email address first.');
  }

  if (!sb) {
    return message(
      'Password reset is available after connecting Supabase in js/config.js.'
    );
  }

  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo:
      location.origin +
      location.pathname.replace('auth.html', 'reset-password.html')
  });

  message(
    error
      ? error.message
      : 'Password reset email sent. Check your inbox.',
    !error
  );
});

$('authForm').addEventListener('submit', async e => {
  e.preventDefault();

  const email = $('email').value.trim().toLowerCase();
  const password = $('password').value;

  if (!email || !password) return;

  const submit = $('submitAuth');

  submit.disabled = true;
  submit.textContent = 'Please wait…';

  try {
    // SUPABASE AUTHENTICATION
    if (sb) {

      if (mode === 'signup') {

        if (role === 'office') {
          throw new Error(
            'Office Team accounts must be authorised by an administrator.'
          );
        }

        const profile = {
          role,
          full_name: $('fullName')?.value.trim(),
          registration_number: $('regNo')?.value.trim() || null,
          maatram_id: $('maatramId')?.value.trim() || null,
          college: $('college')?.value.trim() || null,
          department: $('department')?.value.trim() || null,
          academic_year: $('academicYear')?.value || null,
          zone: $('zone')?.value || null,
          phone: $('phone')?.value.trim() || null
        };

        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: profile
          }
        });

        if (error) throw error;

        if (data.session) {
          location.href = 'portal.html' +
            (new URLSearchParams(location.search).get('view') === 'leaderboard'
              ? '?view=leaderboard'
              : '');

          return;
        }

        message(
          'Account created. Check your email to confirm your address, then log in.',
          true
        );

      } else {

        const { data, error } = await sb.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        const { data: pr } = await sb
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        if (pr?.role && pr.role !== role) {
          await sb.auth.signOut();

          throw new Error(
            `This account belongs to the ${pr.role} portal. Choose the correct account type.`
          );
        }

        location.href = 'portal.html' +
          (new URLSearchParams(location.search).get('view') === 'leaderboard'
            ? '?view=leaderboard'
            : '');

        return;
      }

    } else {

      // DEMO MODE
      if (!cfg.DEMO_MODE) {
        throw new Error(
          'Connect Supabase first in js/config.js.'
        );
      }

      // OFFICE TEAM DEMO LOGIN
      if (role === 'office') {

        const demo = {
          id: 'demo-office-' + email,
          role: 'office',
          email: email,
          full_name: 'Maatram Office Team',
          zone: '—'
        };

        localStorage.setItem(
          'maatram_demo_user',
          JSON.stringify(demo)
        );

        location.href = 'portal.html';
        return;
      }

      // STUDENT AND ALUMNI DEMO ACCOUNTS
      const demo = {
        id: 'demo-' + email,
        role,
        email,

        full_name:
          $('fullName')?.value.trim() || email.split('@')[0],

        registration_number:
          $('regNo')?.value.trim() || 'Demo registration',

        maatram_id:
          $('maatramId')?.value.trim() || 'Pending',

        college:
          $('college')?.value.trim() || 'Demo College',

        department:
          $('department')?.value.trim() || 'Not set',

        academic_year:
          $('academicYear')?.value || '2nd Year',

        zone:
          $('zone')?.value || 'Zone I',

        phone:
          $('phone')?.value.trim() || 'Not set'
      };

      localStorage.setItem(
        'maatram_demo_user',
        JSON.stringify(demo)
      );

      location.href = 'portal.html' +
        (new URLSearchParams(location.search).get('view') === 'leaderboard'
          ? '?view=leaderboard'
          : '');
    }

  } catch (err) {

    message(
      err.message || 'Something went wrong. Please try again.'
    );

  } finally {

    submit.disabled = false;

    submit.textContent =
      mode === 'signup' ? 'Create account →' : 'Log in →';
  }
});
