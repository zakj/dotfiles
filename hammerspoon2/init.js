// This stays plain JavaScript because Hammerspoon evaluates init.js outside its
// module system, where the `exports` that tsc emits for a module is undefined.

// First, so that saving a fix reloads even if the config throws.
require("./reload.js").watchSource();
require("./config.js");
