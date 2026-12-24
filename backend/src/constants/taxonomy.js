export const H = 36e5;
export const D = 24 * H;
export const T0 = +new Date(2026, 11, 24, 21, 35);

export const TAX = {
  'Inquiry / Help': ['Antivirus', 'Email', 'Internal Application'],
  Software: ['Email', 'Operating System'],
  Hardware: ['CPU', 'Disk', 'Keyboard', 'Memory', 'Monitor', 'Mouse'],
  Network: ['DHCP', 'DNS', 'IP Address', 'VPN', 'Wireless'],
  Database: ['DB2', 'MS SQL Server', 'Oracle'],
  'Password Reset': ['(None)'],
};

export const TOP = [
  ['vpn', 'Network', 'VPN', /vpn|remote access/g, 0.95, 'VPN says connection failed', 'VPN client cannot connect. Likely a stale session or expired sign-in.', ['Quit the VPN app fully, then open it again.', 'Switch Wi-Fi off and on.', 'Sign in again and approve the prompt on your phone.']],
  ['wifi', 'Network', 'Wireless', /wi-?fi|wireless|hotspot/g, 0.88, 'No Wi-Fi in the meeting room', 'Device cannot join the wireless network.', ['Switch Wi-Fi off, wait ten seconds, and switch it on.', 'Forget the office network, then join it again.', 'Move closer to the access point and retry.']],
  ['dns', 'Network', 'DNS', /website|web ?page|intranet|dns|site.{0,12}(open|load)/g, 0.78, 'Intranet page will not open', 'One site fails to load while others work. Likely a name lookup problem.', ['Open the page in a private window.', 'Close the browser fully and open it again.', 'Restart the laptop to refresh its network settings.']],
  ['lan', 'Network', 'DHCP', /network (is )?down|no network|cable|whole floor|dhcp|ip address/g, 0.48, 'No network at two desks', 'Several wired desks are offline. Likely a switch or address problem.', []],
  ['pw', 'Password Reset', '(None)', /password|locked out|lock(ed)? (out|account)|reset my/g, 0.96, 'Locked out after three wrong passwords', 'Account locked after failed sign-ins.', ['Open the password reset page.', 'Confirm the code sent to your phone.', 'Choose a new password, then restart Outlook.']],
  ['outlook', 'Software', 'Email', /outlook|e?-?mail(s|box)?|calendar|attachment/g, 0.93, 'Outlook is not receiving new email', 'Outlook is not syncing. Likely offline mode or an old saved sign-in.', ['Check that Work Offline is switched off in Send / Receive.', 'Close Outlook fully and open it again.', 'Sign in again if Outlook asks you to.']],
  ['slow', 'Software', 'Operating System', /slow|updat|freez|hang|restart|windows/g, 0.89, 'Computer is slow after the update', 'Slow performance after a system update.', ['Save your work and restart the computer.', 'Close the apps you are not using.', 'Let any waiting updates finish, then restart once more.']],
  ['blue', 'Software', 'Operating System', /blue screen|crash|won.?t (start|boot|turn on)|error code/g, 0.5, 'Blue screen twice this morning', 'Repeated system crash. Needs a log check by a technician.', []],
  ['monitor', 'Hardware', 'Monitor', /monitor|screen|display|projector/g, 0.94, 'Second monitor is not detected', 'External display is not recognised.', ['Unplug the display cable and push it back in.', 'Press Windows + P and choose Extend.', 'Try the other input on the monitor.']],
  ['keyb', 'Hardware', 'Keyboard', /keyboard|keys?\b|typing/g, 0.91, 'Keyboard types the wrong characters', 'Keyboard layout has probably changed.', ['Press Windows + Space to check the keyboard language.', 'Unplug the keyboard and plug it back in.', 'Try the keyboard in another USB port.']],
  ['mouse', 'Hardware', 'Mouse', /mouse|cursor|pointer|trackpad/g, 0.82, 'Mouse pointer freezes', 'Pointer stops responding now and then.', ['Charge the mouse or change its battery.', 'Move its receiver to another USB port.', 'Switch the mouse off and on.']],
  ['disk', 'Hardware', 'Disk', /noise|grinding|hard (disk|drive)|disk/g, 0.45, 'Laptop makes a grinding noise', 'Possible failing drive. Needs a hands-on check.', []],
  ['av', 'Inquiry / Help', 'Antivirus', /antivirus|virus|malware|scan/g, 0.8, 'Antivirus says it is out of date', 'Protection definitions have not updated.', ['Connect to the office network or VPN.', 'Open the antivirus app and choose Update now.', 'Restart the laptop and check the status again.']],
  ['app', 'Inquiry / Help', 'Internal Application', /payroll|portal|report|application|erp|\bapp\b/g, 0.42, "Payroll report shows last month's figures", 'Data problem in an internal application. The caller cannot fix it.', []],
  ['ora', 'Database', 'Oracle', /oracle/g, 0.38, 'Oracle test database refuses connections', 'Database listener is refusing connections.', []],
  ['sql', 'Database', 'MS SQL Server', /sql|database|db2|server access/g, 0.31, 'Read access needed on the sales server', 'Access request that needs approval.', []],
].map(([k, cat, sub, re, conf, subj, sum, steps]) => ({ k, cat, sub, re, conf, subj, sum, steps }));

export const ALT = {
  vpn: ['VPN drops every few minutes', 'VPN keeps asking me to sign in'],
  wifi: ['Wi-Fi is weak near the kitchen', 'Laptop will not join the office Wi-Fi'],
  dns: ['Intranet shows an error page', 'HR website will not load'],
  lan: ['Desk phone and PC lost the network', 'New desk has no network point'],
  pw: ['Forgot my Windows password', 'Account locked after my holiday'],
  outlook: ['Outlook keeps asking for my password', 'Shared calendar is missing', 'Cannot open email attachments'],
  slow: ['Laptop freezes when I open files', 'Start-up takes ten minutes'],
  blue: ['Laptop will not start', 'Computer restarts by itself'],
  monitor: ['Monitor flickers', 'Projector shows no picture'],
  keyb: ['Some keys do not respond', 'Keyboard typing symbols, not letters'],
  mouse: ['Trackpad stopped working', 'Wireless mouse will not connect'],
  disk: ['Disk is almost full', 'Clicking sound from my laptop'],
  av: ['Antivirus scan will not finish', 'Virus warning when I open a file'],
  app: ['Leave request page shows an error', 'Expense report cannot be submitted'],
  ora: ['Oracle query times out', 'Oracle user account expired'],
  sql: ['SQL report server is offline', 'DB2 job failed overnight'],
};

export const PEOPLE = [
  'Meera Joshi', 'Tom Becker', 'Aisha Khan', 'Luis Romero', 'Hannah Cole',
  'Vikram Shah', 'Grace Lin', 'Omar Farid', 'Ella Novak', 'Ben Carter',
  'Nadia Aziz', 'Yuki Tanaka', 'Paul Mensah',
];

export const ME = 'Rahul Verma';
export const USER = 'Priya Nair';
export const STATES = ['New', 'On hold', 'In progress', 'Resolved', 'Closed'];
export const PRI = ['Critical', 'High', 'Moderate', 'Low'];

export const newCfg = () => ({
  th: 0.7,
  days: 2,
  auto: true,
  pause: true,
  thanks: true,
  igAuto: true,
  igNo: true,
  link: true,
  down: 'none',
  sla: { Critical: 4, High: 8, Moderate: 48, Low: 120 },
  techs: {
    'Priya Nair': true,
    'Arjun Mehta': true,
    'Daniel Okafor': true,
    'Sofia Reyes': true,
    'Kavya Iyer': true,
  },
  open: 'We received your incident.',
  head: 'Suggested quick fix',
  note: "If this fixed it, you don't need to do anything. We'll close the incident in {days} days.\nStill stuck? Reply to this email and a technician will take over.",
});

export const newChat = () => ({
  msgs: [{ t: 'Hello. What is not working? Describe it in your own words, or pick a topic.' }],
  step: 'idle',
  q: '',
  topic: null,
  id: null,
  after: null,
});
