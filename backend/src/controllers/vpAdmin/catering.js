const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Meal Plans
exports.getMealPlans = async (req, res) => {
  try {
    const plans = await prisma.mealPlan.findMany({
      orderBy: { created_at: 'desc' },
    });
    res.json(plans);
  } catch (error) {
    logError('Get meal plans error:', error);
    res.status(500).json({ error: 'Failed to fetch meal plans' });
  }
};


exports.createMealPlan = async (req, res) => {
  try {
    const plan = await prisma.mealPlan.create({
      data: req.body,
    });
    res.status(201).json(plan);
  } catch (error) {
    logError('Create meal plan error:', error);
    res.status(500).json({ error: 'Failed to create meal plan' });
  }
};


// Food Inventory
exports.getFoodInventory = async (req, res) => {
  try {
    const inventory = await prisma.foodInventory.findMany({
      orderBy: { item_name: 'asc' },
    });
    res.json(inventory);
  } catch (error) {
    logError('Get food inventory error:', error);
    res.status(500).json({ error: 'Failed to fetch food inventory' });
  }
};


exports.createFoodInventory = async (req, res) => {
  try {
    const item = await prisma.foodInventory.create({
      data: req.body,
    });
    res.status(201).json(item);
  } catch (error) {
    logError('Create food inventory error:', error);
    res.status(500).json({ error: 'Failed to create food inventory item' });
  }
};


// Food Transactions
exports.getFoodTransactions = async (req, res) => {
  try {
    const transactions = await prisma.foodTransaction.findMany({
      orderBy: { transaction_date: 'desc' },
    });
    res.json(transactions);
  } catch (error) {
    logError('Get food transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch food transactions' });
  }
};


exports.createFoodTransaction = async (req, res) => {
  try {
    const { item_name, transaction_type, quantity, unit_cost } = req.body;

    const transaction = await prisma.foodTransaction.create({
      data: {
        item_name,
        transaction_type,
        quantity: parseFloat(quantity),
        unit_cost: parseFloat(unit_cost),
        total_cost: parseFloat(quantity) * parseFloat(unit_cost),
        transaction_date: new Date(),
        reference: req.body.reference || null,
        notes: req.body.notes || null,
      },
    });

    // Update inventory stock if applicable
    const inventory = await prisma.foodInventory.findFirst({
      where: { item_name },
    });

    if (inventory) {
      const newQuantity = transaction_type === 'RESTOCK'
        ? inventory.quantity + parseFloat(quantity)
        : inventory.quantity - parseFloat(quantity);

      await prisma.foodInventory.update({
        where: { inventory_id: inventory.inventory_id },
        data: { quantity: newQuantity },
      });
    }

    res.status(201).json(transaction);
  } catch (error) {
    logError('Create food transaction error:', error);
    res.status(500).json({ error: 'Failed to create food transaction' });
  }
};
