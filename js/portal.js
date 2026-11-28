
const cfg = window.MAATRAM_CONFIG || {};
const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.DEMO_MODE);

let sb = null;
let user = null;
let profile = null;
let sample = [
  {name:'Ananya S',role:'student',reg:'MAA2401',college:'ABC Engineering College',year:'2nd Year',zone:'Zone I',activities:12,hours:28,points:'—',photo:'AS'},
  {name:'Kavin R',role:'student',reg:'MAA2402',college:'ABC Engineering College',year:'2nd Year',zone:'Zone I',activities:10,hours:22,points:'—',photo:'KR'},
  {name:'Meera P',role:'student',reg:'MAA2403',college:'XYZ Institute of Technology',year:'3rd Year',zone:'Zone II',activities:9,hours:20,points:'—',photo:'MP'},
  {name:'Arjun V',role:'student',reg:'MAA2404',college:'XYZ Institute of Technology',year:'1st Year',zone:'Zone II',activities:8,hours:17,points:'—',photo:'AV'},
  {name:'Diya M',role:'student',reg:'MAA2405',college:'ABC Engineering College',year:'4th Year',zone:'Zone I',activities:7,hours:16,points:'—',photo:'DM'},
  {name:'Nithya K',role:'alumni',reg:'MAT-A101',college:'—',year:'Alumni',zone:'Zone I',activities:15,hours:36,points:'—',photo:'NK'},
  {name:'Rahul S',role:'alumni',reg:'MAT-A102',college:'—',year:'Alumni',zone:'Zone III',activities:11,hours:25,points:'—',photo:'RS'},
  {name:'Priya D',role:'alumni',reg:'MAT-A103',college:'—',year:'Alumni',zone:'Zone II',activities:8,hours:19,points:'—',photo:'PD'}
];

const categories = ['School Visit','PV','KK','Siragugal','Kudugala','Televerification','Office'];
let liveContributions = [];
let officeContributions = [];
let officeProfiles = [];
let officeCategories = [];
let officePage = 'overview';

const $ = id => document.getElementById(id);

function toast(message) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2800);
}

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[char]));
}

function initials(name = 'M') {
  return String(name).trim().split(/\s+/).map(x => x[0]).slice(0,2).join('').toUpperCase();
}

async function boot() {
  if (configured) {
    const { data, error } = await sb.auth.getSession();
    if (error || !data.session) {
      location.href = 'auth.html';
      return;
    }

    user = data.session.user;

    const { data: p, error: profileError } = await sb
      .from('profiles').select('*').eq('id', user.id).single();

    if (profileError || !p) {
      toast('Profile not found. Contact the portal administrator.');
      return;
    }

    profile = p;

    const { data: totals, error: totalsError } = await sb
      .from('verified_contribution_totals')
      .select('*')
      .order('activity_count', { ascending: false });

    if (!totalsError && totals) {
      sample = totals.map(x => ({
        id: x.volunteer_id,
        role: x.role,
        name: x.full_name,
        reg: x.registration_number || x.maatram_id || '—',
        college: x.college || '—',
        year: x.academic_year || (x.role === 'alumni' ? 'Alumni' : '—'),
        zone: x.zone || '—',
        activities: x.activity_count || 0,
        hours: Number(x.total_hours || 0),
        points: x.total_points === null ? '—' : x.total_points,
        photo: initials(x.full_name || 'M')
      }));
    }

    const { data: cs, error: contributionError } = await sb
      .from('contributions')
      .select('id,volunteer_id,hours,category_id,volunteering_categories(name)')
      .eq('status', 'approved');

    if (!contributionError && cs) liveContributions = cs;
  } else {
    try {
      profile = JSON.parse(localStorage.getItem('maatram_demo_user') || 'null');
    } catch {
      profile = null;
    }

    if (!profile) {
      location.href = 'auth.html';
      return;
    }

    user = { email: profile.email, id: profile.id || 'demo-user' };
  }

  const role = profile.role || 'student';
  const name = profile.full_name || user.email?.split('@')[0] || 'Volunteer';

  $('roleLabel').textContent = `${role.toUpperCase()} PORTAL`;
  $('welcomeTitle').textContent = `Welcome, ${name.split(' ')[0]}!`;
  $('welcomeSub').textContent = role === 'student'
    ? 'Your contributions. Your community. Your impact.'
    : role === 'alumni'
      ? 'Your experience continues to inspire change.'
      : 'Maatram Office Team';

  $('userNameChip').textContent = name;
  $('avatarInitial').innerHTML = profile.avatar_url
    ? `<img src="${esc(profile.avatar_url)}" alt="Profile photo">`
    : initials(name);

  $('profileShortcut').addEventListener('click', () => {
    if (profile.role === 'office') officeRender('profile');
    else render('profile');
  });

  $('signOut').addEventListener('click', async () => {
    if (sb) await sb.auth.signOut();
    localStorage.removeItem('maatram_demo_user');
    location.href = 'index.html';
  });

  if (role === 'office') {
    await loadOfficeData();
    renderOffice();
    return;
  }

  buildNav(role);
  const requested = new URLSearchParams(location.search).get('view');
  render(requested === 'leaderboard'
    ? (role === 'student' ? 'college' : 'top')
    : 'volunteer');
}

/* ---------------- STUDENT AND ALUMNI NAVIGATION ---------------- */

function buildNav(role) {
  const items = role === 'student'
    ? [['volunteer','♡','Volunteer'],['college','▦','College'],['zone','⌖','Zone']]
    : [['volunteer','♡','Volunteer'],['top','🏆','Top Volunteers']];

  const html = items.map(([id, icon, label]) =>
    `<button data-page="${id}"><span>${icon}</span>${label}</button>`
  ).join('');

  $('desktopNav').innerHTML = html;
  $('mobileNav').innerHTML = html;

  document.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => render(button.dataset.page));
  });
}

function setActive(page) {
  document.querySelectorAll('[data-page]').forEach(button => {
    button.classList.toggle('active', button.dataset.page === page);
  });
}

function render(page) {
  setActive(page);
  const el = $('dashboardContent');
  el.classList.remove('fade-in');
  void el.offsetWidth;
  el.classList.add('fade-in');

  if (page === 'volunteer') el.innerHTML = volunteerView();
  else if (page === 'college') el.innerHTML = collegeView();
  else if (page === 'zone') el.innerHTML = zoneView();
  else if (page === 'top') el.innerHTML = topView();
  else if (page === 'profile') el.innerHTML = profileView();

  wirePage(page);
}

function categoryStats(cat) {
  if (configured) {
    const records = liveContributions.filter(c => c.volunteering_categories?.name === cat);
    const own = records.filter(c => c.volunteer_id === profile.id);
    return {
      total: new Set(records.map(c => c.volunteer_id)).size,
      own: own.length,
      hours: own.reduce((n, c) => n + Number(c.hours || 0), 0)
    };
  }

  const own = sample.find(x => x.name === profile.full_name);
  const total = cat === 'School Visit' ? 18 : cat === 'PV' ? 12 :
    cat === 'KK' ? 9 : cat === 'Siragugal' ? 14 :
    cat === 'Kudugala' ? 8 : cat === 'Televerification' ? 6 : 11;

  return {
    total,
    own: Math.max(0, Math.min(total,
      Math.floor((own?.activities || 0) / 3) + (cat.length % 3))),
    hours: cat === 'Office' ? null : Math.max(0, Math.floor((own?.hours || 0) / 7))
  };
}

function volunteerView() {
  const isAlumni = profile.role === 'alumni';
  const people = sample.filter(x => x.role === profile.role);
  const mine = people.find(x => x.id === profile.id || x.name === profile.full_name);

  return `
    <div class="eyebrow">${isAlumni ? 'ALUMNI VOLUNTEERING' : 'YOUR VOLUNTEERING'}</div>
    <h2 class="section-title">Explore activities</h2>
    <div class="dash-grid" style="margin-bottom:26px">
      <div class="stat-card"><strong>7</strong><span>Activity categories</span></div>
      <div class="stat-card"><strong>${people.length}</strong><span>${isAlumni ? 'Alumni' : 'Student'} volunteers in leaderboard</span></div>
      <div class="stat-card"><strong>${mine?.activities ?? '—'}</strong><span>Your approved activities</span></div>
    </div>
    <div class="category-grid">
      ${categories.map(cat => {
        const stat = categoryStats(cat);
        return `<article class="category-item">
          <div><strong>${esc(cat)}</strong>
          <small>${stat.total} ${configured ? 'verified' : 'sample'} volunteers · ${stat.own} your participation</small>
          <small>${stat.hours === null ? 'Hours not recorded' : `${stat.hours} ${configured ? 'verified' : 'sample'} hours`}</small></div>
          <button class="secondary-btn category-open" data-cat="${esc(cat)}" style="padding:8px 12px;font-size:12px">View</button>
        </article>`;
      }).join('')}
    </div>
    <div id="categoryDetail" style="margin-top:22px"></div>
    ${configured ? '' : '<p class="muted" style="font-size:12px;margin-top:18px">Sample preview data is for interface testing only.</p>'}`;
}

function detailHtml(cat) {
  const records = liveContributions.filter(c => c.volunteering_categories?.name === cat);
  const rows = configured
    ? [...new Map(records.map(c => [c.volunteer_id, {
        ...sample.find(x => x.id === c.volunteer_id), hours: c.hours
      }]).filter(([key, value]) => value)).values()]
    : sample.filter(x => x.role === profile.role).slice(0,4);

  const stat = categoryStats(cat);

  return `<section class="panel fade-in">
    <div class="eyebrow">ACTIVITY DETAILS</div>
    <h2 class="section-title">${esc(cat)}</h2>
    <div class="dash-grid">
      <div class="stat-card"><strong>${stat.total}</strong><span>${configured ? 'Verified' : 'Sample'} volunteers</span></div>
      <div class="stat-card"><strong>${stat.own}</strong><span>Your approved participation</span></div>
      <div class="stat-card"><strong>${configured ? stat.hours + ' h' : (stat.hours === null ? '—' : stat.hours + ' h')}</strong><span>Recorded hours</span></div>
    </div>
    <h3 style="font-family:'Baloo Thambi 2';font-size:24px;margin:22px 0 10px">Participant list</h3>
    <div class="table-wrap"><table>
      <thead><tr><th>Volunteer</th><th>Type</th><th>College / Maatram ID</th><th>Zone</th></tr></thead>
      <tbody>${rows.map(x => `<tr>
        <td>${esc(x.name)}</td><td>${esc(x.role)}</td>
        <td>${esc(x.college === '—' ? x.reg : x.college)}</td>
        <td>${esc(x.zone)}</td>
      </tr>`).join('') || '<tr><td colspan="4">No approved participation recorded yet.</td></tr>'}</tbody>
    </table></div>
  </section>`;
}

function collegeView() {
  return `<div class="eyebrow">STUDENT LEADERBOARD</div>
    <h2 class="section-title">College rankings</h2>
    <p class="muted">Compare verified student contributions by zone, college and academic year.</p>
    <div class="filters">
      <select id="collegeZone"><option value="">All zones</option><option>Zone I</option><option>Zone II</option><option>Zone III</option></select>
      <select id="collegeSelect"><option value="">All colleges</option></select>
      <select id="yearSelect"><option value="">All years</option><option>1st Year</option><option>2nd Year</option><option>3rd Year</option><option>4th Year</option></select>
    </div>
    <div id="collegeTable">${rankingTable(sample.filter(x => x.role === 'student'))}</div>
    <p class="muted" style="font-size:12px;margin-top:14px">Rankings use approved contribution totals. Points remain unset until Maatram confirms the official scoring rules.</p>`;
}

function zoneView() {
  return `<div class="eyebrow">STUDENT LEADERBOARD</div>
    <h2 class="section-title">Zone rankings</h2>
    <p class="muted">Discover leading student volunteers across Maatram zones.</p>
    <div class="filters"><select id="zoneSelect">
      <option value="">Choose a zone</option><option>Zone I</option><option>Zone II</option><option>Zone III</option>
    </select></div>
    <div id="zoneTable"><div class="notice">Choose a zone to view its volunteer leaderboard.</div></div>`;
}

function topView() {
  return `<div class="eyebrow">ALUMNI LEADERBOARD</div>
    <h2 class="section-title">Top alumni volunteers</h2>
    <p class="muted">Celebrating alumni contributions recorded by the Maatram community.</p>
    <div id="alumniTable">${rankingTable(sample.filter(x => x.role === 'alumni'))}</div>
    <p class="muted" style="font-size:12px;margin-top:14px">Official rankings use approved contributions. Points remain unset until Maatram confirms the scoring rules.</p>`;
}

function rankingTable(rows) {
  const sorted = [...rows].sort((a,b) => b.activities - a.activities);

  return `<div class="table-wrap"><table>
    <thead><tr><th>Rank</th><th>Volunteer</th><th>Registration / Maatram ID</th><th>College</th><th>Year</th><th>Activities</th><th>Hours</th><th>Points</th></tr></thead>
    <tbody>${sorted.map((x,i) => `<tr>
      <td><span class="rank-medal">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i+1}</span></td>
      <td><strong>${esc(x.name)}</strong></td><td>${esc(x.reg)}</td>
      <td>${esc(x.college)}</td><td>${esc(x.year)}</td>
      <td>${x.activities}</td><td>${x.hours}</td><td>${esc(x.points)}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function profileView() {
  const student = profile.role === 'student';
  const fields = student
    ? [['Registration number','registration_number'],['Maatram ID','maatram_id'],['College','college'],['Department','department'],['Academic year','academic_year'],['Zone','zone'],['Phone','phone'],['Email','email']]
    : [['Maatram ID','maatram_id'],['Zone','zone'],['Phone','phone'],['Email','email']];

  const editFields = student
    ? [['Full name','full_name','text'],['Maatram ID','maatram_id','text'],['College','college','text'],['Department','department','text'],['Academic year','academic_year','year'],['Zone','zone','zone'],['Phone','phone','tel']]
    : [['Full name','full_name','text'],['Maatram ID','maatram_id','text'],['Zone','zone','zone'],['Phone','phone','tel']];

  return `<div class="eyebrow">YOUR ACCOUNT</div><h2 class="section-title">My profile</h2>
    <section class="panel"><div class="profile-grid">
      ${fields.map(([label,key]) => `<div class="profile-value"><small>${label}</small><strong>${esc(key === 'email' ? user.email : (profile[key] || 'Not provided'))}</strong></div>`).join('')}
    </div>
    <form id="profileForm" class="form-stack" style="margin-top:26px">
      <h3 class="section-title" style="font-size:27px;margin:0">Update profile</h3>
      <div class="profile-grid">${editFields.map(([label,key,type]) => `<label class="field">${label}
        ${type === 'year'
          ? `<select name="${key}"><option value="">Select</option>${['1st Year','2nd Year','3rd Year','4th Year'].map(v => `<option ${profile[key] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`
          : type === 'zone'
            ? `<select name="${key}"><option value="">Select zone</option>${['Zone I','Zone II','Zone III'].map(v => `<option ${profile[key] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`
            : `<input name="${key}" type="${type}" value="${esc(profile[key] || '')}" ${key === 'full_name' ? 'required' : ''}>`}
      </label>`).join('')}</div>
      <label class="field">Profile photo<input id="avatarFile" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <button class="primary-btn" type="submit">Save profile changes</button>
    </form></section>`;
}

/* ---------------- OFFICE TEAM DATA ---------------- */

async function loadOfficeData() {
  if (!configured) {
    officeProfiles = [
      ...sample.map((person, index) => ({
        id: `demo-person-${index}`,
        full_name: person.name,
        role: person.role,
        registration_number: person.role === 'student' ? person.reg : null,
        maatram_id: person.role === 'alumni' ? person.reg : null,
        college: person.college,
        academic_year: person.year,
        zone: person.zone,
        email: `${person.name.toLowerCase().replace(/\s/g,'.')}@example.com`
      }))
    ];

    officeCategories = categories.map((name, index) => ({ id: `demo-cat-${index}`, name }));

    officeContributions = [
      {id:'DEMO-001',volunteer_id:'demo-person-0',category_id:'demo-cat-0',activity_date:'2026-11-26',description:'School awareness visit and student interaction.',hours:3,status:'pending',review_note:''},
      {id:'DEMO-002',volunteer_id:'demo-person-1',category_id:'demo-cat-1',activity_date:'2026-11-25',description:'Participated in a community volunteering activity.',hours:2,status:'pending',review_note:''},
      {id:'DEMO-003',volunteer_id:'demo-person-5',category_id:'demo-cat-3',activity_date:'2026-11-24',description:'Supported a Siragugal programme.',hours:4,status:'approved',review_note:''},
      {id:'DEMO-004',volunteer_id:'demo-person-2',category_id:'demo-cat-2',activity_date:'2026-11-23',description:'KK activity record for review.',hours:2,status:'rejected',review_note:'Sample rejection for preview.'},
      {id:'DEMO-005',volunteer_id:'demo-person-3',category_id:'demo-cat-0',activity_date:'2026-11-22',description:'Possible duplicate activity entry.',hours:3,status:'pending',review_note:'Demo duplicate-check example.'}
    ];
    return;
  }

  try {
    const { data: contributions, error: contributionError } = await sb
      .from('contributions')
      .select('*')
      .order('activity_date', { ascending: false });

    if (contributionError) throw contributionError;
    officeContributions = contributions || [];

    const volunteerIds = [...new Set(officeContributions.map(c => c.volunteer_id).filter(Boolean))];

    let profileQuery = sb.from('profiles').select('*').in('role', ['student','alumni']);
    const { data: profiles, error: profileError } = await profileQuery;
    if (profileError) throw profileError;

    officeProfiles = profiles || [];

    const { data: categoryRows, error: categoryError } = await sb
      .from('volunteering_categories').select('*');

    if (categoryError) throw categoryError;
    officeCategories = categoryRows || [];

    // Keep profiles for volunteers whose records are visible to this office account.
    if (volunteerIds.length && !officeProfiles.length) {
      toast('No volunteer profiles were returned. Check office access permissions.');
    }
  } catch (error) {
    console.error('Office data loading error:', error);
    toast(`Could not load office records: ${error.message || 'Check database permissions.'}`);
  }
}

function officePerson(id) {
  return officeProfiles.find(person => person.id === id);
}

function officeCategory(id) {
  return officeCategories.find(category => category.id === id)?.name || 'Uncategorised';
}

function officeEnrichedRecords() {
  return officeContributions.map(record => ({
    ...record,
    person: officePerson(record.volunteer_id),
    categoryName: officeCategory(record.category_id)
  }));
}

function officeCounts() {
  const records = officeContributions;
  return {
    pending: records.filter(x => x.status === 'pending').length,
    approved: records.filter(x => x.status === 'approved' && !x.duplicate_of).length,
    rejected: records.filter(x => x.status === 'rejected').length,
    duplicates: records.filter(x => !!x.duplicate_of).length,
    students: officeProfiles.filter(x => x.role === 'student').length,
    alumni: officeProfiles.filter(x => x.role === 'alumni').length
  };
}

/* ---------------- OFFICE TEAM NAVIGATION ---------------- */

function renderOffice() {
  $('welcomeTitle').textContent = `Welcome, ${(profile.full_name || 'Office Team').split(' ')[0]}!`;
  $('welcomeSub').textContent = 'Manage volunteer records and review contributions.';
  officeRender(officePage);
}

function officeRender(page) {
  officePage = page;
  const navItems = [
    ['overview','⌂','Overview'],
    ['reviews','✓','Contribution Reviews'],
    ['students','♙','Students'],
    ['alumni','♧','Alumni'],
    ['records','▤','Volunteer Records'],
    ['reports','▥','Reports'],
    ['profile','◎','Office Profile']
  ];

  const html = navItems.map(([id, icon, label]) =>
    `<button data-office-page="${id}" class="${id === page ? 'active' : ''}">
      <span>${icon}</span>${label}
    </button>`
  ).join('');

  $('desktopNav').innerHTML = html;
  $('mobileNav').innerHTML = html;

  document.querySelectorAll('[data-office-page]').forEach(button => {
    button.addEventListener('click', () => officeRender(button.dataset.officePage));
  });

  const content = $('dashboardContent');
  content.classList.remove('fade-in');
  void content.offsetWidth;
  content.classList.add('fade-in');

  if (page === 'overview') content.innerHTML = officeOverview();
  else if (page === 'reviews') content.innerHTML = officeReviews();
  else if (page === 'students') content.innerHTML = officeDirectory('student');
  else if (page === 'alumni') content.innerHTML = officeDirectory('alumni');
  else if (page === 'records') content.innerHTML = officeRecords();
  else if (page === 'reports') content.innerHTML = officeReports();
  else if (page === 'profile') content.innerHTML = officeProfile();

  wireOfficePage(page);
}

function officeOverview() {
  const c = officeCounts();

  return `<div class="eyebrow">OFFICE TEAM WORKSPACE</div>
    <h2 class="section-title">Office dashboard</h2>
    <p class="muted">A central workspace for volunteer contribution administration.</p>
    <div class="dash-grid office-stat-grid">
      <div class="stat-card"><strong>${c.pending}</strong><span>Pending reviews</span></div>
      <div class="stat-card"><strong>${c.approved}</strong><span>Approved contributions</span></div>
      <div class="stat-card"><strong>${c.rejected}</strong><span>Rejected contributions</span></div>
      <div class="stat-card"><strong>${c.duplicates}</strong><span>Duplicate-marked records</span></div>
      <div class="stat-card"><strong>${c.students}</strong><span>Student accounts</span></div>
      <div class="stat-card"><strong>${c.alumni}</strong><span>Alumni accounts</span></div>
    </div>
    <section class="panel office-section">
      <div class="eyebrow">ACTION REQUIRED</div>
      <h3 class="section-title">Contribution reviews</h3>
      <p class="muted">${c.pending} contribution(s) are waiting for review.</p>
      <button class="primary-btn" data-office-go="reviews">Open review queue</button>
    </section>
    ${configured ? '' : '<p class="notice office-demo-note">Demo Mode: these are sample records. Decisions made here are not saved to Supabase.</p>'}`;
}

function officeReviews() {
  const rows = officeEnrichedRecords().filter(x => x.status === 'pending');

  return `<div class="eyebrow">OFFICE TEAM / REVIEWS</div>
    <h2 class="section-title">Contribution reviews</h2>
    <p class="muted">Review submitted volunteer activities before they are included in verified totals.</p>
    <div class="office-toolbar">
      <span class="office-count">${rows.length} pending record(s)</span>
      <button class="secondary-btn" id="officeRefresh">Refresh records</button>
    </div>
    ${rows.length ? `<div class="office-review-list">
      ${rows.map(record => officeReviewCard(record)).join('')}
    </div>` : `<section class="panel office-empty"><div class="office-empty-icon">✓</div><h3>All caught up!</h3><p class="muted">There are no pending contributions to review.</p></section>`}
    ${configured ? '' : '<p class="notice office-demo-note">Demo Mode: approve and reject actions change only the sample preview in this browser session.</p>'}`;
}

function officeReviewCard(record) {
  const person = record.person || {};
  const volunteerName = person.full_name || 'Volunteer profile unavailable';
  const identity = person.registration_number || person.maatram_id || '—';

  return `<article class="office-review-card">
    <div class="office-review-top">
      <div><div class="eyebrow">${esc(record.categoryName)}</div>
        <h3>${esc(volunteerName)}</h3>
        <p class="muted">${esc(person.role || 'Volunteer')} · ${esc(identity)}</p>
      </div>
      <span class="office-status pending">Pending</span>
    </div>
    <div class="office-record-meta">
      <span><b>Activity date</b>${esc(record.activity_date || '—')}</span>
      <span><b>Hours</b>${esc(record.hours ?? '—')}</span>
      <span><b>Zone</b>${esc(person.zone || '—')}</span>
      <span><b>College</b>${esc(person.college || '—')}</span>
    </div>
    <p class="office-description">${esc(record.description || 'No description provided.')}</p>
    <label class="field office-review-note">Review note
      <textarea data-review-note="${esc(record.id)}" rows="2" placeholder="Optional note for this decision"></textarea>
    </label>
    <div class="office-actions">
      <button class="primary-btn office-approve" data-review-id="${esc(record.id)}">Approve</button>
      <button class="secondary-btn office-reject" data-review-id="${esc(record.id)}">Reject</button>
      <button class="secondary-btn office-duplicate" data-review-id="${esc(record.id)}">Mark duplicate</button>
    </div>
  </article>`;
}

function officeDirectory(role) {
  const people = officeProfiles.filter(person => person.role === role);
  const label = role === 'student' ? 'Students' : 'Alumni';

  return `<div class="eyebrow">OFFICE TEAM / DIRECTORY</div>
    <h2 class="section-title">${label} management</h2>
    <p class="muted">View registered ${label.toLowerCase()} and their portal details.</p>
    <div class="filters"><input class="office-search" id="directorySearch" placeholder="Search name, ID, college or zone"></div>
    <div class="office-count">${people.length} ${label.toLowerCase()} found</div>
    <div id="directoryTable">${officePeopleTable(people, role)}</div>
    ${configured ? '' : '<p class="notice office-demo-note">Demo directory data is illustrative and is not connected to real accounts.</p>'}`;
}

function officePeopleTable(people, role) {
  return `<div class="table-wrap"><table>
    <thead><tr><th>Name</th><th>Email</th><th>${role === 'student' ? 'Registration No.' : 'Maatram ID'}</th><th>College</th><th>Year</th><th>Zone</th></tr></thead>
    <tbody>${people.map(person => `<tr>
      <td><strong>${esc(person.full_name || '—')}</strong></td>
      <td>${esc(person.email || '—')}</td>
      <td>${esc(person.registration_number || person.maatram_id || '—')}</td>
      <td>${esc(person.college || '—')}</td>
      <td>${esc(person.academic_year || (role === 'alumni' ? 'Alumni' : '—'))}</td>
      <td>${esc(person.zone || '—')}</td>
    </tr>`).join('') || `<tr><td colspan="6">No ${role} records found.</td></tr>`}</tbody>
  </table></div>`;
}

function officeRecords() {
  const rows = officeEnrichedRecords().sort((a,b) =>
    String(b.activity_date || '').localeCompare(String(a.activity_date || ''))
  );

  return `<div class="eyebrow">OFFICE TEAM / RECORDS</div>
    <h2 class="section-title">Volunteer records</h2>
    <p class="muted">Review contribution history, approval status and possible duplicate entries.</p>
    <div class="filters">
      <select id="recordStatus"><option value="">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
      <select id="recordRole"><option value="">All volunteer types</option><option value="student">Students</option><option value="alumni">Alumni</option></select>
      <input id="recordSearch" placeholder="Search volunteer or activity">
    </div>
    <div id="officeRecordsTable">${officeRecordsTable(rows)}</div>`;
}

function officeRecordsTable(rows) {
  return `<div class="table-wrap"><table>
    <thead><tr><th>Volunteer</th><th>Type</th><th>Activity</th><th>Date</th><th>Hours</th><th>Status</th><th>Duplicate</th></tr></thead>
    <tbody>${rows.map(record => `<tr>
      <td>${esc(record.person?.full_name || 'Unknown')}</td>
      <td>${esc(record.person?.role || '—')}</td>
      <td>${esc(record.categoryName)}</td>
      <td>${esc(record.activity_date || '—')}</td>
      <td>${esc(record.hours ?? '—')}</td>
      <td><span class="office-status ${esc(record.status)}">${esc(record.status || 'unknown')}</span></td>
      <td>${record.duplicate_of ? 'Yes' : 'No'}</td>
    </tr>`).join('') || '<tr><td colspan="7">No contribution records found.</td></tr>'}</tbody>
  </table></div>`;
}

function officeReports() {
  const c = officeCounts();
  const approvedHours = officeContributions
    .filter(x => x.status === 'approved' && !x.duplicate_of)
    .reduce((total, x) => total + Number(x.hours || 0), 0);

  const byCategory = officeCategories.map(category => ({
    name: category.name,
    count: officeContributions.filter(record =>
      record.category_id === category.id && record.status === 'approved' && !record.duplicate_of
    ).length
  }));

  return `<div class="eyebrow">OFFICE TEAM / ANALYTICS</div>
    <h2 class="section-title">Reports & analytics</h2>
    <p class="muted">A summary of the contribution records currently available to the office account.</p>
    <div class="dash-grid">
      <div class="stat-card"><strong>${c.approved}</strong><span>Approved contributions</span></div>
      <div class="stat-card"><strong>${approvedHours}</strong><span>Approved volunteer hours</span></div>
      <div class="stat-card"><strong>${c.pending}</strong><span>Pending reviews</span></div>
    </div>
    <section class="panel office-section">
      <h3 class="section-title">Approved activities by category</h3>
      ${byCategory.map(item => `<div class="office-bar-row">
        <div><span>${esc(item.name)}</span><strong>${item.count}</strong></div>
        <div class="office-bar"><span style="width:${byCategory.length ? Math.min(100, item.count / Math.max(1, ...byCategory.map(x => x.count)) * 100) : 0}%"></span></div>
      </div>`).join('')}
    </section>
    <p class="muted office-small">Points are not calculated because the official Maatram scoring rules have not yet been supplied. Reports exclude records marked as duplicates.</p>
    ${configured ? '' : '<p class="notice office-demo-note">These figures are based on sample preview records only.</p>'}`;
}

function officeProfile() {
  const fields = [
    ['Name', profile.full_name || '—'],
    ['Email', user.email || profile.email || '—'],
    ['Account role', 'Office Team'],
    ['Zone', profile.zone || 'Not provided'],
    ['Phone', profile.phone || 'Not provided']
  ];

  return `<div class="eyebrow">OFFICE TEAM / ACCOUNT</div>
    <h2 class="section-title">Office profile</h2>
    <section class="panel"><div class="profile-grid">
      ${fields.map(([label,value]) => `<div class="profile-value"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('')}
    </div>
    <p class="muted office-small">Office account details are displayed here. Account role and access permissions are controlled by the portal authentication system.</p>
    </section>`;
}

/* ---------------- OFFICE ACTIONS ---------------- */

async function updateContribution(recordId, action) {
  const record = officeContributions.find(x => String(x.id) === String(recordId));
  if (!record || record.status !== 'pending') {
    toast('This record is no longer pending.');
    return;
  }

  const noteField = document.querySelector(`[data-review-note="${CSS.escape(String(recordId))}"]`);
  const note = noteField?.value?.trim() || '';

  if (action === 'reject' && !note) {
    toast('Please add a short reason before rejecting.');
    noteField?.focus();
    return;
  }

  if (action === 'duplicate') {
    const candidates = officeContributions.filter(x =>
      x.id !== record.id &&
      x.volunteer_id === record.volunteer_id &&
      x.category_id === record.category_id &&
      x.activity_date === record.activity_date
    );

    const possibleDuplicate = candidates[0];

    if (!possibleDuplicate) {
      toast('No matching record was found to link as a duplicate.');
      return;
    }

    if (!confirm('Mark this contribution as a duplicate of the matching record?')) return;

    if (configured) {
      try {
        const { error } = await sb.from('contributions')
          .update({
            duplicate_of: possibleDuplicate.id,
            status: 'rejected',
            verified_by: user.id,
            verified_at: new Date().toISOString(),
            review_note: note || 'Marked as duplicate.'
          })
          .eq('id', record.id)
          .eq('status', 'pending');

        if (error) throw error;
      } catch (error) {
        console.error(error);
        toast(`Could not mark duplicate: ${error.message}`);
        return;
      }
    } else {
      record.duplicate_of = possibleDuplicate.id;
      record.status = 'rejected';
      record.review_note = note || 'Demo duplicate record.';
    }

    toast(configured ? 'Duplicate record updated.' : 'Demo duplicate marked.');
    await refreshOfficeData();
    officeRender('records');
    return;
  }

  const newStatus = action === 'approve' ? 'approved' : 'rejected';

  if (!confirm(`Are you sure you want to ${action} this contribution?`)) return;

  if (configured) {
    try {
      const { error } = await sb.from('contributions')
        .update({
          status: newStatus,
          verified_by: user.id,
          verified_at: new Date().toISOString(),
          review_note: note || null
        })
        .eq('id', record.id)
        .eq('status', 'pending');

      if (error) throw error;
    } catch (error) {
      console.error(error);
      toast(`Could not update contribution: ${error.message}`);
      return;
    }
  } else {
    record.status = newStatus;
    record.review_note = note;
  }

  toast(configured ? `Contribution ${newStatus}.` : `Demo contribution ${newStatus}.`);
  await refreshOfficeData();
  officeRender('reviews');
}

async function refreshOfficeData() {
  if (configured) await loadOfficeData();
}

function wireOfficePage(page) {
  document.querySelectorAll('[data-office-go]').forEach(button => {
    button.addEventListener('click', () => officeRender(button.dataset.officeGo));
  });

  if (page === 'reviews') {
    $('officeRefresh')?.addEventListener('click', async () => {
      await refreshOfficeData();
      officeRender('reviews');
      toast('Records refreshed.');
    });

    document.querySelectorAll('.office-approve').forEach(button =>
      button.addEventListener('click', () => updateContribution(button.dataset.reviewId, 'approve'))
    );

    document.querySelectorAll('.office-reject').forEach(button =>
      button.addEventListener('click', () => updateContribution(button.dataset.reviewId, 'reject'))
    );

    document.querySelectorAll('.office-duplicate').forEach(button =>
      button.addEventListener('click', () => updateContribution(button.dataset.reviewId, 'duplicate'))
    );
  }

  if (page === 'students' || page === 'alumni') {
    $('directorySearch')?.addEventListener('input', event => {
      const query = event.target.value.toLowerCase().trim();
      const role = page === 'students' ? 'student' : 'alumni';
      const filtered = officeProfiles.filter(person => person.role === role).filter(person =>
        [person.full_name, person.email, person.registration_number, person.maatram_id, person.college, person.zone]
          .some(value => String(value || '').toLowerCase().includes(query))
      );
      $('directoryTable').innerHTML = officePeopleTable(filtered, role);
    });
  }

  if (page === 'records') {
    const applyFilters = () => {
      let rows = officeEnrichedRecords();
      const status = $('recordStatus').value;
      const role = $('recordRole').value;
      const query = $('recordSearch').value.toLowerCase().trim();

      if (status) rows = rows.filter(x => x.status === status);
      if (role) rows = rows.filter(x => x.person?.role === role);
      if (query) rows = rows.filter(x =>
        [x.person?.full_name, x.categoryName, x.description, x.activity_date]
          .some(value => String(value || '').toLowerCase().includes(query))
      );

      $('officeRecordsTable').innerHTML = officeRecordsTable(rows);
    };

    ['recordStatus','recordRole','recordSearch'].forEach(id =>
      $(id).addEventListener('input', applyFilters)
    );
  }
}

/* ---------------- PAGE EVENT HANDLERS ---------------- */

function wirePage(page) {
  if (page === 'volunteer') {
    document.querySelectorAll('.category-open').forEach(button => {
      button.addEventListener('click', () => {
        $('categoryDetail').innerHTML = detailHtml(button.dataset.cat);
        $('categoryDetail').scrollIntoView({ behavior:'smooth', block:'start' });
      });
    });
  }

  if (page === 'college') {
    const colleges = [...new Set(sample.filter(x => x.role === 'student')
      .map(x => x.college).filter(x => x && x !== '—'))].sort();

    $('collegeSelect').innerHTML = '<option value="">All colleges</option>' +
      colleges.map(college => `<option>${esc(college)}</option>`).join('');

    ['collegeZone','collegeSelect','yearSelect'].forEach(id => {
      $(id).addEventListener('change', () => {
        let rows = sample.filter(x => x.role === 'student');
        if ($('collegeZone').value) rows = rows.filter(x => x.zone === $('collegeZone').value);
        if ($('collegeSelect').value) rows = rows.filter(x => x.college === $('collegeSelect').value);
        if ($('yearSelect').value) rows = rows.filter(x => x.year === $('yearSelect').value);
        $('collegeTable').innerHTML = rankingTable(rows);
      });
    });
  }

  if (page === 'zone') {
    $('zoneSelect').addEventListener('change', () => {
      const zone = $('zoneSelect').value;
      const rows = sample.filter(x => x.role === 'student' && x.zone === zone);
      $('zoneTable').innerHTML = zone
        ? rankingTable(rows)
        : '<div class="notice">Choose a zone to view its volunteer leaderboard.</div>';
    });
  }

  if (page === 'profile') {
    $('profileForm').addEventListener('submit', async event => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      const changes = Object.fromEntries(formData.entries());

      try {
        const file = $('avatarFile').files[0];

        if (file) {
          if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
          if (file.size > 3 * 1024 * 1024) throw new Error('Profile image must be 3 MB or smaller.');

          if (sb) {
            const path = `${user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
            const { error: uploadError } = await sb.storage.from('avatars')
              .upload(path, file, { upsert:true, contentType:file.type });
            if (uploadError) throw uploadError;

            const { data: urlData } = sb.storage.from('avatars').getPublicUrl(path);
            changes.avatar_url = urlData.publicUrl;
          } else {
            changes.avatar_url = await new Promise((resolve,reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = reject;
              reader.readAsDataURL(file);
            });
          }
        }

        if (sb) {
          const { error } = await sb.from('profiles').update(changes).eq('id', user.id);
          if (error) throw error;
        }

        profile = { ...profile, ...changes };
        if (!sb) localStorage.setItem('maatram_demo_user', JSON.stringify(profile));

        $('avatarInitial').innerHTML = profile.avatar_url
          ? `<img src="${esc(profile.avatar_url)}" alt="Profile photo">`
          : esc(initials(profile.full_name || 'M'));

        $('userNameChip').textContent = profile.full_name || 'My profile';
        toast('Profile updated successfully.');
        render('profile');
      } catch (error) {
        toast(error.message || 'Could not update profile.');
      }
    });
  }
}

if (configured) {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
}

boot();
