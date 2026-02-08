import { UserCategory } from '../models/index.js';
import { body, validationResult } from 'express-validator';

// Default expense categories
const defaultCategories = [
  { name: 'Food & Dining', icon: '🍕', color: '#e74c3c' },
  { name: 'Transportation', icon: '🚗', color: '#3498db' },
  { name: 'Entertainment', icon: '🎬', color: '#9b59b6' },
  { name: 'Shopping', icon: '🛍️', color: '#e91e63' },
  { name: 'Utilities', icon: '💡', color: '#f39c12' },
  { name: 'Rent', icon: '🏠', color: '#27ae60' },
  { name: 'Travel', icon: '✈️', color: '#00bcd4' },
  { name: 'Healthcare', icon: '🏥', color: '#ff5722' },
  { name: 'Groceries', icon: '🛒', color: '#8bc34a' },
  { name: 'Other', icon: '📁', color: '#6c757d' }
];

// Validation for creating a category
export const createCategoryValidation = [
  body('name').trim().notEmpty().withMessage('Category name is required'),
  body('icon').optional().isString(),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Invalid color format')
];

// Get user's categories (custom + defaults)
export async function getCategories(req, res) {
  try {
    const userId = req.user.id;

    const userCategories = await UserCategory.findAll({
      where: { userId },
      order: [['name', 'ASC']]
    });

    // Combine user categories with defaults
    const customNames = userCategories.map(c => c.name.toLowerCase());
    const filteredDefaults = defaultCategories.filter(
      d => !customNames.includes(d.name.toLowerCase())
    );

    const allCategories = [
      ...userCategories.map(c => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        isCustom: true
      })),
      ...filteredDefaults.map((d, index) => ({
        id: `default-${index}`,
        name: d.name,
        icon: d.icon,
        color: d.color,
        isCustom: false
      }))
    ];

    res.json({ categories: allCategories });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
}

// Create a custom category
export async function createCategory(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const userId = req.user.id;
    const { name, icon = '📁', color = '#6c757d' } = req.body;

    // Check if category already exists for this user
    const existing = await UserCategory.findOne({
      where: { userId, name }
    });

    if (existing) {
      return res.status(400).json({ error: 'Category already exists' });
    }

    const category = await UserCategory.create({
      userId,
      name,
      icon,
      color
    });

    res.status(201).json({
      category: {
        id: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        isCustom: true
      }
    });
  } catch (error) {
    console.error('Create category error:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
}

// Update a custom category
export async function updateCategory(req, res) {
  try {
    const { categoryId } = req.params;
    const userId = req.user.id;
    const { name, icon, color } = req.body;

    const category = await UserCategory.findOne({
      where: { id: categoryId, userId }
    });

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    if (name) category.name = name;
    if (icon) category.icon = icon;
    if (color) category.color = color;

    await category.save();

    res.json({
      category: {
        id: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        isCustom: true
      }
    });
  } catch (error) {
    console.error('Update category error:', error);
    res.status(500).json({ error: 'Failed to update category' });
  }
}

// Delete a custom category
export async function deleteCategory(req, res) {
  try {
    const { categoryId } = req.params;
    const userId = req.user.id;

    const category = await UserCategory.findOne({
      where: { id: categoryId, userId }
    });

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    await category.destroy();

    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    console.error('Delete category error:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
}

export default {
  createCategoryValidation,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
