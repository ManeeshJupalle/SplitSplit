import { Currency } from '../models/index.js';

// Default currencies to seed
const defaultCurrencies = [
  { code: 'USD', name: 'US Dollar', symbol: '$', exchangeRate: 1.0 },
  { code: 'EUR', name: 'Euro', symbol: '€', exchangeRate: 0.92 },
  { code: 'GBP', name: 'British Pound', symbol: '£', exchangeRate: 0.79 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', exchangeRate: 83.12 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', exchangeRate: 149.50 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', exchangeRate: 1.36 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', exchangeRate: 1.53 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', exchangeRate: 7.24 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', exchangeRate: 0.88 },
  { code: 'MXN', name: 'Mexican Peso', symbol: '$', exchangeRate: 17.15 }
];

// Get all currencies
export async function getCurrencies(req, res) {
  try {
    let currencies = await Currency.findAll({
      order: [['code', 'ASC']]
    });

    // Seed default currencies if none exist
    if (currencies.length === 0) {
      await Currency.bulkCreate(defaultCurrencies);
      currencies = await Currency.findAll({
        order: [['code', 'ASC']]
      });
    }

    res.json({ currencies });
  } catch (error) {
    console.error('Get currencies error:', error);
    res.status(500).json({ error: 'Failed to fetch currencies' });
  }
}

// Convert amount between currencies
export async function convertCurrency(req, res) {
  try {
    const { amount, fromCurrency, toCurrency } = req.body;

    if (!amount || !fromCurrency || !toCurrency) {
      return res.status(400).json({ error: 'Amount, fromCurrency, and toCurrency are required' });
    }

    const from = await Currency.findOne({ where: { code: fromCurrency } });
    const to = await Currency.findOne({ where: { code: toCurrency } });

    if (!from || !to) {
      return res.status(404).json({ error: 'Currency not found' });
    }

    // Convert to USD first, then to target currency
    const amountInUSD = parseFloat(amount) / parseFloat(from.exchangeRate);
    const convertedAmount = amountInUSD * parseFloat(to.exchangeRate);

    res.json({
      originalAmount: parseFloat(amount),
      originalCurrency: fromCurrency,
      convertedAmount: Math.round(convertedAmount * 100) / 100,
      targetCurrency: toCurrency,
      exchangeRate: parseFloat(to.exchangeRate) / parseFloat(from.exchangeRate)
    });
  } catch (error) {
    console.error('Convert currency error:', error);
    res.status(500).json({ error: 'Failed to convert currency' });
  }
}

// Update exchange rates (admin function or scheduled job)
export async function updateExchangeRates(req, res) {
  try {
    const { rates } = req.body;

    if (!rates || typeof rates !== 'object') {
      return res.status(400).json({ error: 'Rates object is required' });
    }

    for (const [code, rate] of Object.entries(rates)) {
      await Currency.update(
        { exchangeRate: rate, lastUpdated: new Date() },
        { where: { code } }
      );
    }

    res.json({ message: 'Exchange rates updated successfully' });
  } catch (error) {
    console.error('Update exchange rates error:', error);
    res.status(500).json({ error: 'Failed to update exchange rates' });
  }
}

export default {
  getCurrencies,
  convertCurrency,
  updateExchangeRates
};
