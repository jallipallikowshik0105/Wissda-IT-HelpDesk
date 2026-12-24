export const H = 36e5;
export const D = 24 * H;
export const T0 = Date.parse('2026-12-24T21:35:00+05:30');

export const TAX = {
  'Inquiry / Help': ['Antivirus', 'Email', 'Internal Application'],
  Software: ['Email', 'Operating System'],
  Hardware: ['CPU', 'Disk', 'Keyboard', 'Memory', 'Monitor', 'Mouse'],
  Network: ['DHCP', 'DNS', 'IP Address', 'VPN', 'Wireless'],
  Database: ['DB2', 'MS SQL Server', 'Oracle'],
  'Password Reset': ['(None)'],
};

export const TOP = [
  ['vpn', 'Network', 'VPN', /vpn|remote access/g, 0.95, 'VPN says connection failed', 'VPN client cannot connect. Likely a stale session or expired sign-in.', [
    'Fully quit the VPN client (right-click its icon in the system tray near the clock and choose Quit/Exit, not just closing the window), wait 10 seconds, then reopen it.',
    'Confirm your internet works by opening a regular website, then toggle Wi-Fi off for 10 seconds and back on to clear any stale network route.',
    'Sign out and sign back in to the VPN app, and approve the MFA push prompt on your phone (if no prompt arrives, check your authenticator app manually).',
    'If it still fails, reply with the exact error text shown in the VPN window and whether you are on home Wi-Fi or a mobile hotspot.',
  ]],
  ['wifi', 'Network', 'Wireless', /wi-?fi|wireless|hotspot/g, 0.88, 'No Wi-Fi in the meeting room', 'Device cannot join the wireless network.', [
    'Click the Wi-Fi icon on the taskbar, turn Wi-Fi off for 10 seconds, and turn it back on. Verify Airplane mode is switched off.',
    'Open Settings -> Network & internet -> Wi-Fi -> Manage known networks, select the office network and choose Forget, then reconnect and re-enter your credentials.',
    'Move closer to the access point or test whether your phone can join the same Wi-Fi network to isolate a device vs. room signal issue.',
    'Restart the laptop to reload the wireless adapter, and reply with whether other devices in the room are also affected.',
  ]],
  ['dns', 'Network', 'DNS', /website|web ?page|intranet|dns|site.{0,12}(open|load)/g, 0.78, 'Intranet page will not open', 'One site fails to load while others work. Likely a name lookup problem.', [
    'Open the page in a private/incognito window (Ctrl + Shift + N in Chrome/Edge) to rule out a stale cookie or cached redirect.',
    'Check that you are connected to the office network or corporate VPN, as internal sites will not resolve over plain home internet.',
    'Close all browser windows completely and reopen, then try a different browser if available.',
    'Restart the laptop to flush the local DNS cache. If it still fails, reply with the exact URL and the error code shown in the browser.',
  ]],
  ['lan', 'Network', 'DHCP', /network (is )?down|no network|cable|whole floor|dhcp|ip address/g, 0.48, 'No network at two desks', 'Several wired desks are offline. Likely a switch or address problem.', []],
  ['pw', 'Password Reset', '(None)', /password|locked out|lock(ed)? (out|account)|reset my/g, 0.96, 'Locked out after three wrong passwords', 'Account locked after failed sign-ins.', [
    'Wait 15 minutes if the account is temporarily locked, or open the company self-service password reset portal from a browser.',
    'Verify your identity using the code or push notification sent to your registered phone/authenticator app.',
    'Set a new password meeting the length and complexity requirements, then wait 2 minutes for it to sync across services.',
    'Sign out and back in to Outlook, Teams, and VPN (and update the saved password on your phone) so old cached credentials do not re-lock the account.',
  ]],
  ['outlook', 'Software', 'Email', /outlook|e?-?mail(s|box)?|calendar|attachment/g, 0.93, 'Outlook is not receiving new email', 'Outlook is not syncing. Likely offline mode or an old saved sign-in.', [
    'In Outlook, click the Send / Receive tab and make sure "Work Offline" is not highlighted; then click "Update Folder" to force a sync.',
    'Check the bottom status bar for "Needs Password" or "Disconnected" — if shown, click it and sign in with your company account and MFA.',
    'Close Outlook completely (check Task Manager with Ctrl + Shift + Esc to end any leftover OUTLOOK.EXE process), then reopen it.',
    'Verify your new emails appear in Outlook on the web (outlook.office.com) — reply and let us know if webmail works so we can rebuild your desktop profile if needed.',
  ]],
  ['slow', 'Software', 'Operating System', /slow|updat|freez|hang|restart|windows/g, 0.89, 'Computer is slow after the update', 'Slow performance after a system update.', [
    'Save your open work and choose Start -> Power -> Restart (use Restart rather than Shut down, since Restart performs a full reload).',
    'Open Task Manager (Ctrl + Shift + Esc) -> Processes tab, sort by CPU and Memory, and note or close any unused app stuck near 100%.',
    'Open Settings -> Windows Update and check whether background updates are still installing or waiting for another reboot.',
    'Wait 5 minutes after restarting for startup indexing to settle; if it stays sluggish, reply with a screenshot of Task Manager sorted by CPU.',
  ]],
  ['blue', 'Software', 'Operating System', /blue screen|crash|won.?t (start|boot|turn on)|error code/g, 0.5, 'Blue screen twice this morning', 'Repeated system crash. Needs a log check by a technician.', []],
  ['monitor', 'Hardware', 'Monitor', /monitor|screen|display|projector/g, 0.94, 'Second monitor is not detected', 'External display is not recognised.', [
    'Check that the monitor power cable is plugged in firmly and its power LED is lit; verify the correct input source (HDMI / DisplayPort / USB-C) is selected using the monitor buttons.',
    'Unplug the video cable at both the laptop and monitor ends (and remove any dock temporarily if possible), wait 5 seconds, and reconnect securely.',
    'Press Windows + P and select Extend (or Duplicate), then open Settings -> System -> Display and click Detect.',
    'If the display is still blank, try a different cable or port and reply with the monitor/dock model so we can check driver updates.',
  ]],
  ['keyb', 'Hardware', 'Keyboard', /keyboard|keys?\b|typing/g, 0.91, 'Keyboard types the wrong characters', 'Keyboard connectivity or input layout issue.', [
    'Check power and battery first: replace AA/AAA batteries with known-fresh ones (confirm +/− polarity) or connect the USB charging cable for 15 minutes, then toggle the physical power switch off and back on and verify the LED lights up.',
    'If it uses a 2.4 GHz USB receiver (dongle), unplug it and move it to a direct USB port on the laptop (avoid unpowered hubs), wait 10 seconds, and try typing in Notepad.',
    'If it connects via Bluetooth, open Settings -> Bluetooth & devices, remove the keyboard, put the keyboard back into pairing mode (hold the pair/connect button until the LED blinks), and pair it again.',
    'If keys still respond incorrectly, press Windows + Space to confirm the keyboard language layout, or open Device Manager (Windows + X) -> Keyboards to check for a yellow warning icon. Reply with the keyboard brand/model and whether the LED turns on after fresh batteries.',
  ]],
  ['mouse', 'Hardware', 'Mouse', /mouse|cursor|pointer|trackpad/g, 0.82, 'Mouse pointer freezes', 'Pointer stops responding now and then.', [
    'Replace the battery or charge the mouse for 15 minutes, toggle the power switch off and back on, and check that the optical sensor underneath is clean and not on a glass/reflective surface.',
    'If using a wireless USB dongle, unplug it and plug it into a different USB port directly on the laptop (not a hub) to reduce interference.',
    'If using Bluetooth, open Settings -> Bluetooth & devices, remove the mouse, put it into pairing mode, and re-pair it.',
    'Restart the laptop to reload the HID driver; reply with the mouse model and whether the built-in trackpad works normally.',
  ]],
  ['disk', 'Hardware', 'Disk', /noise|grinding|hard (disk|drive)|disk/g, 0.45, 'Laptop makes a grinding noise', 'Possible failing drive. Needs a hands-on check.', []],
  ['av', 'Inquiry / Help', 'Antivirus', /antivirus|virus|malware|scan/g, 0.8, 'Antivirus says it is out of date', 'Protection definitions have not updated.', [
    'Connect to the office network or corporate VPN so the endpoint agent can reach the internal update server.',
    'Open the antivirus / Windows Security app -> Virus & threat protection -> Protection updates, and click "Check for updates" (or Update now).',
    'Wait for the download to finish, then restart the laptop and confirm the status icon turns green.',
    'If the update fails with an error code, reply with a screenshot of the message so IT can push definitions remotely.',
  ]],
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
