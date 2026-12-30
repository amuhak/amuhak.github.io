// The upright view's walk: where its pictures stand, the path, and their files.
import keys from '../art/walk/port/keys.json';
import ways from '../art/walk/port/ways.json';
const files = require.context('../art/walk/port', true, /\.bin$/);
export { keys, ways, files };
