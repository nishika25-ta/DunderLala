// Who works here: looks, roles and how each person carries themselves.
// build: w = body width, h = height. pace = walking speed multiplier.

export const CAST = {
  michael: { name: 'Michael Scott', role: 'Team Leader', skin: '#eab892', hair: '#3b2a1f', hairStyle: 'short', jacket: '#34406a', inner: '#f4f4f4', tie: '#c8323c', pants: '#2a3350', mouth: 'grin', build: { w: 1.05, h: 1.0 }, pace: 1.0 },
  dwight: { name: 'Dwight Schrute', role: 'Researcher', skin: '#f1c49d', hair: '#7a5630', hairStyle: 'part', top: '#d9b23c', shortSleeves: true, tie: '#6a4722', pants: '#54432f', glasses: true, brows: 'stern', mouth: 'flat', build: { w: 1.05, h: 1.03 }, pace: 1.3 },
  jim: { name: 'Jim Halpert', role: 'Scriptwriter', skin: '#f2c8a6', hair: '#7b4b29', hairStyle: 'messy', top: '#a9c8ea', tie: '#3a5584', pants: '#3d4350', mouth: 'smirk', build: { w: 0.95, h: 1.1 }, pace: 0.85 },
  pam: { name: 'Pam Beesly', role: 'Visual Director', skin: '#f6ccab', hair: '#a85a31', hairStyle: 'curly', cardigan: '#e9a4b8', inner: '#fbf3ea', skirt: '#6a6a8c', legs: '#f0c4a4', mouth: 'smile', blush: true, build: { w: 0.92, h: 0.96 }, pace: 1.0 },
  oscar: { name: 'Oscar Martinez', role: 'Fact-checker', skin: '#c98f64', hair: '#1f1a17', hairStyle: 'side', jacket: '#6c8763', inner: '#ece7da', tie: '#7a3f4a', pants: '#3a3a40', mouth: 'flat', build: { w: 0.98, h: 0.98 }, pace: 1.0 },
  kelly: { name: 'Kelly Kapoor', role: 'Packager', skin: '#c68a64', hair: '#151013', hairStyle: 'long', top: '#e4489f', skirt: '#b0347c', legs: '#b87a56', mouth: 'grin', blush: true, build: { w: 0.9, h: 0.93 }, pace: 1.15 },
  darryl: { name: 'Darryl Philbin', role: 'Video Producer', skin: '#6e4631', hair: '#1a1210', hairStyle: 'buzz', top: '#4d5b78', inner: '#c9d2e0', pants: '#2f3440', goatee: true, mouth: 'flat', build: { w: 1.12, h: 1.08 }, pace: 0.85 },
  angela: { name: 'Angela Martin', role: 'QA Reviewer', skin: '#f8d6bb', hair: '#ead27c', hairStyle: 'bun', cardigan: '#a9a3b8', inner: '#fbf6ff', skirt: '#54436a', legs: '#eec9ac', brows: 'stern', mouth: 'flat', build: { w: 0.85, h: 0.86 }, pace: 1.1 },
  ryan: { name: 'Ryan Howard', role: 'The Temp', skin: '#e2b28c', hair: '#2a1d16', hairStyle: 'slick', jacket: '#2a2a31', inner: '#3a3a44', pants: '#222228', stubble: true, mouth: 'smirk', build: { w: 0.92, h: 0.98 }, pace: 0.95 },
  kevin: { name: 'Kevin Malone', role: 'Accounting', skin: '#f0c6a2', hair: '#5b4028', hairStyle: 'bald', top: '#7f9a8c', tie: '#3d4f47', pants: '#4a4a52', mouth: 'grin', build: { w: 1.4, h: 1.02 }, pace: 0.7 },
  stanley: { name: 'Stanley Hudson', role: 'Sales', skin: '#6a4430', hair: '#2a211d', hairStyle: 'bald', top: '#c9b18a', tie: '#6b3a2a', pants: '#4b4038', glasses: true, mustache: true, build: { w: 1.32, h: 1.0 }, pace: 0.65 },
  phyllis: { name: 'Phyllis Vance', role: 'Sales', skin: '#f5d0b4', hair: '#b08a5a', hairStyle: 'curly', cardigan: '#8a6fa8', inner: '#f3e9f7', skirt: '#4d3d5e', legs: '#eec6a8', mouth: 'smile', build: { w: 1.2, h: 0.95 }, pace: 0.8 },
  andy: { name: 'Andy Bernard', role: 'Sales', skin: '#f3c9a8', hair: '#6a4526', hairStyle: 'side', top: '#f0c9d6', tie: '#3f7a5a', pants: '#b9a070', mouth: 'grin', build: { w: 1.0, h: 1.02 }, pace: 1.1 },
  meredith: { name: 'Meredith Palmer', role: 'Supplier Relations', skin: '#f4cdb0', hair: '#b5452a', hairStyle: 'long', top: '#4f8a84', pants: '#3f4658', mouth: 'smirk', build: { w: 1.0, h: 0.95 }, pace: 0.85 },
  creed: { name: 'Creed Bratton', role: 'Quality Assurance', skin: '#eac3a4', hair: '#d9d9d6', hairStyle: 'bald', top: '#7b7f8c', tie: '#39393f', pants: '#35353b', mouth: 'smirk', build: { w: 0.95, h: 0.98 }, pace: 0.9 },
  toby: { name: 'Toby Flenderson', role: 'Human Resources', skin: '#f0c7a6', hair: '#a8783f', hairStyle: 'short', top: '#b7b0a0', tie: '#6a6f7a', pants: '#56524b', brows: 'sad', mouth: 'flat', build: { w: 0.98, h: 0.97 }, pace: 0.75 },
  erin: { name: 'Erin Hannon', role: 'Reception', skin: '#f6cfb1', hair: '#b7572f', hairStyle: 'ponytail', top: '#7fb8d8', skirt: '#34516b', legs: '#efc8aa', mouth: 'grin', blush: true, build: { w: 0.88, h: 0.95 }, pace: 1.2 },
};

export const firstName = (key) => (CAST[key] ? CAST[key].name.split(' ')[0] : key);

// Who shows up in the team dock for each mode, and what they do there.
export const TEAMS = {
  general: [
    'michael', 'dwight', 'jim', 'pam', 'andy', 'phyllis', 'stanley',
    'angela', 'kevin', 'oscar', 'erin', 'darryl', 'meredith', 'creed',
    'ryan', 'kelly', 'toby',
  ],
};

export const GENERAL_ROLES = {
  michael: 'Does the work',
  ryan: 'General helper',
  creed: 'Explores files',
  oscar: 'Makes the plan',
};

export const roleFor = (key, mode) => (mode === 'general' && GENERAL_ROLES[key]) || CAST[key].role;
export const WOMEN = ['pam', 'kelly', 'angela', 'phyllis', 'meredith', 'erin'];
