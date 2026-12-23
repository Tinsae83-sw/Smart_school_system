const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Inventory
exports.getInventory = async (req, res) => {
  try {
    const inventory = await prisma.inventory.findMany({
      orderBy: { item_name: 'asc' },
    });
    res.json(inventory);
  } catch (error) {
    logError('Get inventory error:', error);
    res.status(500).json({ error: 'Failed to fetch inventory' });
  }
};


exports.createInventory = async (req, res) => {
  try {
    const item = await prisma.inventory.create({
      data: {
        ...req.body,
        item_code: `INV-${Date.now()}`,
      },
    });
    res.status(201).json(item);
  } catch (error) {
    logError('Create inventory error:', error);
    res.status(500).json({ error: 'Failed to create inventory item' });
  }
};


exports.updateInventory = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await prisma.inventory.update({
      where: { inventory_id: parseInt(id) },
      data: req.body,
    });
    res.json(item);
  } catch (error) {
    logError('Update inventory error:', error);
    res.status(500).json({ error: 'Failed to update inventory' });
  }
};


// Inventory Transactions
exports.getInventoryTransactions = async (req, res) => {
  try {
    const transactions = await prisma.inventoryTransaction.findMany({
      include: {
        inventory: {
          select: { item_name: true },
        },
      },
      orderBy: { transaction_date: 'desc' },
    });

    const formatted = transactions.map(t => ({
      ...t,
      item_name: t.inventory?.item_name || 'Unknown',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get inventory transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch inventory transactions' });
  }
};


exports.createInventoryTransaction = async (req, res) => {
  try {
    const { inventory_id, transaction_type, quantity, unit_cost, total_cost, reference, transaction_date, document_number, notes, performed_by } = req.body;

    // Get current stock
    const inventory = await prisma.inventory.findUnique({
      where: { inventory_id: parseInt(inventory_id) },
    });

    if (!inventory) {
      return res.status(404).json({ error: 'Inventory item not found' });
    }

    const newStock = transaction_type === 'IN' 
      ? inventory.current_stock + quantity
      : inventory.current_stock - quantity;

    if (newStock < 0) {
      return res.status(400).json({ error: 'Insufficient stock' });
    }

    // Handle performed_by - use user ID from request if provided as string, otherwise use authenticated user
    const performerId = performed_by && !isNaN(parseInt(performed_by)) 
      ? parseInt(performed_by) 
      : req.user?.id || 1;

    // Create transaction
    const transaction = await prisma.inventoryTransaction.create({
      data: {
        inventory_id: parseInt(inventory_id),
        transaction_type,
        quantity,
        remaining_stock: newStock,
        unit_cost: unit_cost ? parseFloat(unit_cost) : null,
        total_cost: total_cost ? parseFloat(total_cost) : null,
        reference,
        transaction_date: transaction_date ? new Date(transaction_date) : new Date(),
        document_number,
        notes,
        performed_by: performerId,
      },
    });

    // Update inventory stock
    await prisma.inventory.update({
      where: { inventory_id: parseInt(inventory_id) },
      data: { current_stock: newStock },
    });

    res.status(201).json(transaction);
  } catch (error) {
    logError('Create inventory transaction error:', error);
    res.status(500).json({ error: 'Failed to create inventory transaction' });
  }
};


// Suppliers
exports.getSuppliers = async (req, res) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { supplier_name: 'asc' },
    });
    res.json(suppliers);
  } catch (error) {
    logError('Get suppliers error:', error);
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
};


exports.createSupplier = async (req, res) => {
  try {
    const supplier = await prisma.supplier.create({
      data: req.body,
    });
    res.status(201).json(supplier);
  } catch (error) {
    logError('Create supplier error:', error);
    res.status(500).json({ error: 'Failed to create supplier' });
  }
};


exports.updateSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    const supplier = await prisma.supplier.update({
      where: { supplier_id: parseInt(id) },
      data: req.body,
    });
    res.json(supplier);
  } catch (error) {
    logError('Update supplier error:', error);
    res.status(500).json({ error: 'Failed to update supplier' });
  }
};


exports.deleteSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.supplier.delete({
      where: { supplier_id: parseInt(id) },
    });
    res.json({ message: 'Supplier deleted successfully' });
  } catch (error) {
    logError('Delete supplier error:', error);
    res.status(500).json({ error: 'Failed to delete supplier' });
  }
};


exports.updateInventoryTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { inventory_id, transaction_type, quantity, unit_cost, total_cost, reference, transaction_date, document_number, notes, performed_by } = req.body;

    // Get current transaction to calculate stock adjustment
    const currentTransaction = await prisma.inventoryTransaction.findUnique({
      where: { transaction_id: parseInt(id) },
    });

    if (!currentTransaction) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    // Calculate stock adjustment
    const oldStockChange = currentTransaction.transaction_type === 'IN' 
      ? currentTransaction.quantity 
      : -currentTransaction.quantity;
    const newStockChange = transaction_type === 'IN' 
      ? quantity 
      : -quantity;
    const stockAdjustment = newStockChange - oldStockChange;

    // Update transaction
    const transaction = await prisma.inventoryTransaction.update({
      where: { transaction_id: parseInt(id) },
      data: {
        inventory_id: parseInt(inventory_id),
        transaction_type,
        quantity,
        unit_cost: unit_cost ? parseFloat(unit_cost) : null,
        total_cost: total_cost ? parseFloat(total_cost) : null,
        reference,
        transaction_date: transaction_date ? new Date(transaction_date) : new Date(),
        document_number,
        notes,
        performed_by: performed_by && !isNaN(parseInt(performed_by)) ? parseInt(performed_by) : req.user?.id || 1,
      },
    });

    // Update inventory stock
    await prisma.inventory.update({
      where: { inventory_id: parseInt(inventory_id) },
      data: { 
        current_stock: { increment: stockAdjustment }
      },
    });

    res.json(transaction);
  } catch (error) {
    logError('Update inventory transaction error:', error);
    res.status(500).json({ error: 'Failed to update inventory transaction' });
  }
};


exports.deleteInventoryTransaction = async (req, res) => {
  try {
    const { id } = req.params;

    // Get current transaction
    const currentTransaction = await prisma.inventoryTransaction.findUnique({
      where: { transaction_id: parseInt(id) },
    });

    if (!currentTransaction) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    // Calculate stock adjustment
    const stockAdjustment = currentTransaction.transaction_type === 'IN' 
      ? -currentTransaction.quantity 
      : currentTransaction.quantity;

    // Delete transaction
    await prisma.inventoryTransaction.delete({
      where: { transaction_id: parseInt(id) },
    });

    // Update inventory stock
    await prisma.inventory.update({
      where: { inventory_id: currentTransaction.inventory_id },
      data: { 
        current_stock: { increment: stockAdjustment }
      },
    });

    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    logError('Delete inventory transaction error:', error);
    res.status(500).json({ error: 'Failed to delete inventory transaction' });
  }
};
