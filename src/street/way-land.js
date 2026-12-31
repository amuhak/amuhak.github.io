// The wide view's walk: where its pictures stand, the path, and their files.
import keys from '../art/walk/land/keys.json';
import ways from '../art/walk/land/ways.json';
const files = require.context('../art/walk/land', true, /\.bin$/);
export { keys, ways, files };
