const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Settings - Categories
exports.getCategories = async (req, res) => {
  try {
    // Mock categories for now
    const categories = [
      { category_id: 1, name: 'LAB_EQUIPMENT', type: 'ASSET', is_active: true },
      { category_id: 2, name: 'FURNITURE', type: 'ASSET', is_active: true },
      { category_id: 3, name: 'COMPUTERS', type: 'ASSET', is_active: true },
      { category_id: 4, name: 'CLASSROOM', type: 'FACILITY', is_active: true },
      { category_id: 5, name: 'SALARIES', type: 'EXPENDITURE', is_active: true },
      { category_id: 6, name: 'OFFICE_SUPPLIES', type: 'INVENTORY', is_active: true },
    ];
    res.json(categories);
  } catch (error) {
    logError('Get categories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
};


exports.createCategory = async (req, res) => {
  try {
    // Mock implementation
    const category = {
      category_id: Date.now(),
      ...req.body,
      is_active: true,
    };
    res.status(201).json(category);
  } catch (error) {
    logError('Create category error:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
};


exports.toggleCategory = async (req, res) => {
  try {
    // Mock implementation
    res.json({ success: true });
  } catch (error) {
    logError('Toggle category error:', error);
    res.status(500).json({ error: 'Failed to toggle category' });
  }
};


exports.deleteCategory = async (req, res) => {
  try {
    // Mock implementation
    res.status(204).send();
  } catch (error) {
    logError('Delete category error:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
};


// Settings - Suppliers
exports.getSettingsSuppliers = async (req, res) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { supplier_name: 'asc' },
    });
    res.json(suppliers);
  } catch (error) {
    logError('Get settings suppliers error:', error);
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
};


exports.createSettingsSupplier = async (req, res) => {
  try {
    const supplier = await prisma.supplier.create({
      data: req.body,
    });
    res.status(201).json(supplier);
  } catch (error) {
    logError('Create settings supplier error:', error);
    res.status(500).json({ error: 'Failed to create supplier' });
  }
};


exports.toggleSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_approved } = req.body;
    const supplier = await prisma.supplier.update({
      where: { supplier_id: parseInt(id) },
      data: { is_approved },
    });
    res.json(supplier);
  } catch (error) {
    logError('Toggle supplier error:', error);
    res.status(500).json({ error: 'Failed to toggle supplier' });
  }
};


// Settings - Preferences
exports.getPreferences = async (req, res) => {
  try {
    // Mock preferences
    const preferences = [
      { preference_key: 'email_notifications', preference_value: 'true', description: 'Receive email notifications for administrative updates' },
      { preference_key: 'push_notifications', preference_value: 'true', description: 'Receive push notifications for urgent matters' },
      { preference_key: 'low_stock_threshold', preference_value: '10', description: 'Minimum stock level before alert' },
      { preference_key: 'currency', preference_value: 'ETB', description: 'Default currency for financial reports' },
    ];
    res.json(preferences);
  } catch (error) {
    logError('Get preferences error:', error);
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
};


exports.updatePreference = async (req, res) => {
  try {
    // Mock implementation
    res.json({ success: true });
  } catch (error) {
    logError('Update preference error:', error);
    res.status(500).json({ error: 'Failed to update preference' });
  }
};
