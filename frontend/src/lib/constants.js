export const H = 36e5;
export const D = 24 * H;

export const ME = 'Rahul Verma';
export const USER = 'Priya Nair';

export const STATES = ['New', 'On hold', 'In progress', 'Resolved', 'Closed'];
export const PRI = ['Critical', 'High', 'Moderate', 'Low'];

export const SC = {
  New: ['#FFE3EA', '#A8123A', '#E5486D'],
  'On hold': ['#FFEFC7', '#704500', '#F2A600'],
  'In progress': ['#DFE9FF', '#1C43B8', '#257DE0'],
  Resolved: ['#D7F5E8', '#0A5F46', '#12805C'],
  Closed: ['#E3E9EC', '#435560', '#8FA3AD'],
};

export const TAX = {
  'Inquiry / Help': ['Antivirus', 'Email', 'Internal Application'],
  Software: ['Email', 'Operating System'],
  Hardware: ['CPU', 'Disk', 'Keyboard', 'Memory', 'Monitor', 'Mouse'],
  Network: ['DHCP', 'DNS', 'IP Address', 'VPN', 'Wireless'],
  Database: ['DB2', 'MS SQL Server', 'Oracle'],
  'Password Reset': ['(None)'],
};

export const QUICK_TOPICS = [
  ['vpn', 'VPN'],
  ['pw', 'Password reset'],
  ['outlook', 'Outlook'],
  ['monitor', 'Monitor'],
  ['app', 'Payroll report'],
];

export const VPN_STEPS = [
  'Quit the VPN app fully, then open it again.',
  'Switch Wi-Fi off and on.',
  'Sign in again and approve the prompt on your phone.',
];

export const NAV = [
  ['home', 'Home'],
  ['mail', 'Employee mailbox'],
  ['queue', 'Incidents'],
  ['logs', 'Logs'],
  ['settings', 'Settings'],
];

export const SAMPLES = {
  vpn: [
    'VPN problem, AI can fix it',
    'VPN says connection failed',
    'Hi team, my VPN shows "connection failed" when I sign in from home. I have restarted the laptop once.',
  ],
  pay: [
    'Payroll problem, needs a person',
    "Payroll report shows last month's figures",
    "Hello, the payroll report still shows November figures. I need the right numbers for tomorrow's review.",
  ],
  ooo: [
    'Out-of-office reply, should be ignored',
    'Automatic reply: On leave until 4 January',
    'I am out of the office and will reply when I return.',
  ],
};

export const BL = '#257DE0';
export const GR = '#00B894';
export const OR = '#F47230';
