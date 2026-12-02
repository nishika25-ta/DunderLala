'use strict';
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Lean mode loads only these built-in tools. Measured: 27k context per message
// instead of 47k with all 30 lean tools, or 69k in the normal CLI.
const CORE_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash', 'Agent', 'Skill', 'WebSearch', 'WebFetch'];
const READ_TOOLS = ['Read', 'Glob', 'Grep', 'Agent', 'Skill', 'WebSearch', 'WebFetch'];
const SAFE_BASH = ['Bash(git status:*)', 'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(ls:*)', 'Bash(npm run:*)', 'Bash(npm test:*)'];
const EDIT_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Agent', 'Task', 'Skill', 'WebSearch', 'WebFetch'];

module.exports = {
  ROOT,
  PORT: Number(process.env.DUNDERLALA_PORT) || 4517,
  HOST: '127.0.0.1',
  // The studio folder: where CLAUDE.md and .claude/agents live. Studio mode runs here.
  STUDIO_DIR: process.env.DUNDERLALA_STUDIO || path.resolve(ROOT, '..'),
  DATA_DIR: path.join(ROOT, 'data'),
  PUBLIC_DIR: path.join(ROOT, 'public'),
  CLAUDE_BIN: process.env.DUNDERLALA_CLAUDE || 'claude',
  GEMINI_BIN: process.env.DUNDERLALA_GEMINI || 'gemini',
  CODEX_BIN: process.env.DUNDERLALA_CODEX || 'codex',

  PROVIDERS: ['claude', 'gemini', 'codex', 'byok'],
  PROVIDER_MODELS: {
    claude: ['haiku', 'sonnet', 'opus'],
    gemini: ['auto', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
    codex: ['auto', 'gpt-5.4-mini', 'gpt-5.4', 'o4-mini'],
    byok: ['deepseek-chat', 'deepseek-reasoner'],
  },
  BYOK_PRESETS: {
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat' },
    groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
    ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.2' },
    custom: { baseUrl: '', model: '' },
  },
  MODES: ['general'],
  MODELS: ['haiku', 'sonnet', 'opus'],
  PERMISSION_MODES: ['acceptEdits', 'default', 'plan', 'auto'],
  ACCESS_LEVELS: ['read', 'edit', 'full'],

  DEFAULT_SETTINGS: {
    mode: 'general',
    provider: 'claude',
    model: 'sonnet',
    geminiModel: 'auto',
    codexModel: 'auto',
    byokPreset: 'deepseek',
    byokBaseUrl: 'https://api.deepseek.com/v1',
    byokModel: 'deepseek-chat',
    lean: true, // skip user plugins/skills/MCP servers and load only the core tools
    permissionMode: 'acceptEdits',
    compactAtTokens: 90000, // dashboard suggests Compact past this context size
    generalDir: path.resolve(ROOT, '..', '..'), // folder General mode works in
    generalAccess: 'edit',
  },

  BYOK_MAX_HISTORY: 12, // last 6 user+assistant turns to keep token usage low
  BYOK_MAX_OUTPUT_TOKENS: 700,

  CORE_TOOLS,

  // Studio mode: tools the team may use without asking (headless mode cannot prompt).
  STUDIO_ALLOWED: [
    ...EDIT_TOOLS,
    'Bash(npx hyperframes:*)', 'Bash(npm run:*)', 'Bash(npm install:*)',
    'Bash(ffmpeg:*)', 'Bash(ffprobe:*)', 'Bash(ls:*)', 'Bash(mkdir:*)',
  ],

  // General mode access levels.
  ACCESS: {
    read: { permissionMode: 'default', tools: READ_TOOLS, allowed: READ_TOOLS },
    edit: { permissionMode: 'acceptEdits', tools: CORE_TOOLS, allowed: [...EDIT_TOOLS, ...SAFE_BASH] },
    full: { permissionMode: 'bypassPermissions', tools: CORE_TOOLS, allowed: [...EDIT_TOOLS, 'Bash'] },
  },

  MEMORY_WORD_LIMIT: 350,
  LOG_LIMIT: 400,
  MAX_BODY_BYTES: 64 * 1024,
  MAX_MESSAGE_CHARS: 8000,
  MAX_TEXT_FILE_BYTES: 256 * 1024,
  MAX_DIR_ENTRIES: 500,
};
