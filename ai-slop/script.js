/** Calculate a fare using proportional additional kilometers, then discount,
 * then the minimum fare. This function has no browser dependencies.
 * @param {number} distanceKm Positive distance in kilometers.
 * @param {'regular'|'student'|'senior'|'pwd'} passengerType
 */
function calculateFare(distanceKm, passengerType = 'regular') {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    throw new RangeError('Enter a distance greater than zero.');
  }
  if (!['regular', 'student', 'senior', 'pwd'].includes(passengerType)) {
    throw new RangeError('Select a valid passenger type.');
  }
  const baseFare = 15;
  const additionalKm = Math.max(0, distanceKm - 1);
  const additionalFare = additionalKm * 5;
  const subtotal = baseFare + additionalFare;
  if (!Number.isFinite(subtotal)) throw new RangeError('Enter a smaller distance.');
  const discountRate = passengerType === 'regular' ? 0 : 0.2;
  const discount = subtotal * discountRate;
  const discountedFare = subtotal - discount;
  const minimumAdjustment = Math.max(0, 15 - discountedFare);
  return { baseFare, additionalKm, additionalFare, subtotal, discountRate,
    discount, minimumAdjustment, total: Math.round(Math.max(15, discountedFare) * 100) / 100 };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { calculateFare };

if (typeof document !== 'undefined') {
  const form = document.getElementById('fare-form');
  const money = value => `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const names = { regular: 'Regular', student: 'Student', senior: 'Senior citizen', pwd: 'PWD' };
  form.addEventListener('submit', event => {
    event.preventDefault();
    const error = document.getElementById('form-error');
    error.hidden = true;
    try {
      const start = form.elements.startingPoint.value.trim();
      const destination = form.elements.destination.value.trim();
      if (!start || !destination) throw new Error('Enter both a starting point and a destination.');
      const distance = Number(form.elements.distance.value);
      const passenger = form.elements.passenger.value;
      const fare = calculateFare(distance, passenger);
      document.getElementById('result-route').textContent = `${start} → ${destination} · ${distance.toLocaleString('en-PH')} km`;
      document.getElementById('fare-total').textContent = money(fare.total);
      document.getElementById('additional-label').textContent = `Additional distance (${Number(fare.additionalKm.toFixed(6))} km × ₱5)`;
      document.getElementById('additional-fare').textContent = money(fare.additionalFare);
      document.getElementById('discount-label').textContent = `${names[passenger]} discount (${fare.discountRate * 100}%)`;
      document.getElementById('discount').textContent = `−${money(fare.discount)}`;
      document.getElementById('minimum-row').hidden = fare.minimumAdjustment <= 0;
      document.getElementById('minimum-adjustment').textContent = money(fare.minimumAdjustment);
      document.getElementById('result-caption').textContent = 'Partial kilometers are charged proportionally. Eligible discounts apply to the full fare, with a ₱15 minimum.';
      document.getElementById('empty-state').hidden = true;
      document.getElementById('fare-result').hidden = false;
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    }
  });
}
