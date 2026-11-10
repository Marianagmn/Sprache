const activities = require('./Activities.js').activities;
const backendActivities = require('../../backend-to-ktor/data/json/activities.json');

const frontendIds = new Set(activities.map(a => a.id));
const backendIds = new Set(backendActivities.map(a => a.id));

const missingInFrontend = [...backendIds].filter(id => !frontendIds.has(id));
const missingInBackend = [...frontendIds].filter(id => !backendIds.has(id));

console.log(`Frontend activities: ${frontendIds.size}`);
console.log(`Backend activities: ${backendIds.size}`);
console.log('');

if (missingInFrontend.length > 0) {
  console.log('Activities in backend but missing in frontend:');
  missingInFrontend.forEach(id => console.log(`  - ${id}`));
}

if (missingInBackend.length > 0) {
  console.log('Activities in frontend but missing in backend:');
  missingInBackend.forEach(id => console.log(`  - ${id}`));
}

if (missingInFrontend.length === 0 && missingInBackend.length === 0) {
  console.log('✅ All activity IDs match between frontend and backend');
  process.exit(0);
} else {
  console.log('');
  console.log('❌ Activity ID mismatch detected');
  process.exit(1);
}
