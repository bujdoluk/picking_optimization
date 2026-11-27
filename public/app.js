const JSON_INDENT = 2;

const form = document.querySelector('#order-form');
const productsInput = document.querySelector('#products');
const result = document.querySelector('#result');

function readCoordinate(id) {
  return Number(document.querySelector(`#${id}`).value);
}

function readOrder() {
  const products = productsInput.value.split(',').map((id) => id.trim()).filter(Boolean);
  const startingPosition = { x: readCoordinate('x'), y: readCoordinate('y'), z: readCoordinate('z') };
  return { products, startingPosition };
}

async function optimize() {
  result.textContent = 'Calculating…';
  try {
    const response = await fetch('/picking/optimize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(readOrder()),
    });
    result.textContent = JSON.stringify(await response.json(), null, JSON_INDENT);
  } catch (error) {
    result.textContent = String(error);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void optimize();
});

void optimize();
