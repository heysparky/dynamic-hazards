// Automatic deploy test: this line arrived without anyone pressing a button.
// Entry point.
Hooks.once("init", () => console.log("dynamic-hazards | init"));
Hooks.once("ready", () => console.log("dynamic-hazards | ready"));
