const activities = require('./Activities.js').activities;
const backendActivities = require('../../backend-to-ktor/data/json/activities.json');

const frontendMap = new Map(activities.map(a => [a.id, a]));
const backendMap = new Map(backendActivities.map(a => [a.id, a]));

let mismatches = [];

activities.forEach(fa => {
  const ba = backendMap.get(fa.id);
  if (!ba) return;

  // Check title
  if (fa.title !== ba.title) {
    mismatches.push({ id: fa.id, field: 'title', frontend: fa.title, backend: ba.title });
  }

  // Check category
  if (fa.category !== ba.category) {
    mismatches.push({ id: fa.id, field: 'category', frontend: fa.category, backend: ba.category });
  }

  // Check iconName
  if (fa.iconName !== ba.iconName) {
    mismatches.push({ id: fa.id, field: 'iconName', frontend: fa.iconName, backend: ba.iconName });
  }
});

if (mismatches.length > 0) {
  console.log('Field mismatches found:');
  mismatches.forEach(m => {
    console.log(`  ${m.id}.${m.field}:`);
    console.log(`    Frontend: ${m.frontend}`);
    console.log(`    Backend:  ${m.backend}`);
  });
  process.exit(1);
} else {
  console.log('✅ All activity fields match between frontend and backend');
  process.exit(0);
}
