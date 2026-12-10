# Trike fare calculator

Open `index.html` in a browser. No installation, internet connection, or build step is required.

The reusable `calculateFare(distanceKm, passengerType)` function in `script.js` accepts a positive numeric distance and `regular`, `student`, `senior`, or `pwd`. It returns the fare and its breakdown without accessing the DOM.

Fare: ₱15 includes the first kilometer, plus ₱5 per additional kilometer. Partial kilometers are proportional. Students, senior citizens, and PWD passengers receive 20% off the full fare; the final fare is at least ₱15 and is rounded to two decimal places.

Examples: 1 km regular = ₱15; 3 km regular = ₱25; 3 km student = ₱20; 1 km senior = ₱15; 2.5 km PWD = ₱18.
