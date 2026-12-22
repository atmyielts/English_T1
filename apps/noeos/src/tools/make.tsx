import type { Tool } from './types';
import { makeOwn, OwnView } from './make-own';
import { makePlugin, PluginView } from './make-pluginview';
import './work.css';
import './make.css';

// Tools for making tools.
export const make: Tool[] = [
  { id: 'template', name: 'Your own problem', what: 'Write it once with letters, and get it with new numbers every time', shelf: 'make', shows: 'use', make: makeOwn, View: OwnView },
  { id: 'plugin', name: 'Your own tool', what: 'A page with your own HTML and JavaScript, safely boxed in', shelf: 'make', shows: 'use', make: makePlugin, View: PluginView },
];
