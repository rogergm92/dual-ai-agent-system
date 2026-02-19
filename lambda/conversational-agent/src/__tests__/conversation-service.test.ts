import {
  createNote,
  getNote,
  getAllNotes,
  updateNote,
  deleteNote,
  createOrder,
  getOrder,
  getAllOrders,
  updateOrderStatus,
  generateTable,
  countItems,
  validateInput,
} from '../conversation-service';

describe('Conversation Service', () => {
  describe('Note CRUD operations', () => {
    it('should create a note with valid data', () => {
      const note = createNote('Test Note', 'This is test content');

      expect(note.id).toBeDefined();
      expect(note.title).toBe('Test Note');
      expect(note.content).toBe('This is test content');
      expect(note.created_at).toBeDefined();
      expect(note.updated_at).toBeDefined();
    });

    it('should retrieve a note by ID', () => {
      const note = createNote('Retrieve Test', 'Content');
      const retrieved = getNote(note.id);

      expect(retrieved).toEqual(note);
    });

    it('should return null for non-existent note', () => {
      const retrieved = getNote('non-existent-id');
      expect(retrieved).toBeNull();
    });

    it('should update a note', async () => {
      const note = createNote('Original', 'Original content');
      // Wait a bit to ensure timestamp changes
      await new Promise(resolve => setTimeout(resolve, 10));
      const updated = updateNote(note.id, 'Updated Title', 'Updated content');

      expect(updated.title).toBe('Updated Title');
      expect(updated.content).toBe('Updated content');
      expect(new Date(updated.updated_at).getTime()).toBeGreaterThanOrEqual(new Date(note.updated_at).getTime());
    });

    it('should delete a note', () => {
      const note = createNote('To Delete', 'Content');
      const deleted = deleteNote(note.id);

      expect(deleted).toBe(true);
      expect(getNote(note.id)).toBeNull();
    });

    it('should throw error when creating note with invalid input', () => {
      expect(() => createNote('', 'Content')).toThrow('Invalid input');
      expect(() => createNote('Title', '')).toThrow('Invalid input');
    });
  });

  describe('Order management operations', () => {
    it('should create an order with valid data', () => {
      const order = createOrder(['item1', 'item2'], 99.99);

      expect(order.id).toBeDefined();
      expect(order.items).toEqual(['item1', 'item2']);
      expect(order.total).toBe(99.99);
      expect(order.status).toBe('pending');
      expect(order.created_at).toBeDefined();
    });

    it('should retrieve an order by ID', () => {
      const order = createOrder(['item1'], 50.0);
      const retrieved = getOrder(order.id);

      expect(retrieved).toEqual(order);
    });

    it('should update order status', async () => {
      const order = createOrder(['item1'], 50.0);
      // Wait a bit to ensure timestamp changes
      await new Promise(resolve => setTimeout(resolve, 10));
      const updated = updateOrderStatus(order.id, 'completed');

      expect(updated.status).toBe('completed');
      expect(new Date(updated.updated_at).getTime()).toBeGreaterThanOrEqual(new Date(order.updated_at).getTime());
    });

    it('should throw error when creating order with empty items', () => {
      expect(() => createOrder([], 50.0)).toThrow('Invalid input');
    });

    it('should throw error when updating non-existent order', () => {
      expect(() => updateOrderStatus('non-existent', 'completed')).toThrow('not found');
    });
  });

  describe('Table generation', () => {
    it('should generate a formatted table', () => {
      const headers = ['Name', 'Age', 'City'];
      const rows = [
        ['Alice', '30', 'NYC'],
        ['Bob', '25', 'LA'],
      ];

      const table = generateTable(headers, rows);

      expect(table).toContain('Name');
      expect(table).toContain('Age');
      expect(table).toContain('City');
      expect(table).toContain('Alice');
      expect(table).toContain('Bob');
    });

    it('should handle empty rows', () => {
      const headers = ['Col1', 'Col2'];
      const rows: string[][] = [];

      const table = generateTable(headers, rows);

      expect(table).toContain('Col1');
      expect(table).toContain('Col2');
    });

    it('should throw error with invalid input', () => {
      expect(() => generateTable([], [])).toThrow('Invalid input');
    });
  });

  describe('Item counting', () => {
    it('should count items in an array', () => {
      const items = ['a', 'b', 'c', 'd'];
      const count = countItems(items);

      expect(count).toBe(4);
    });

    it('should return 0 for empty array', () => {
      const count = countItems([]);
      expect(count).toBe(0);
    });

    it('should throw error for non-array input', () => {
      expect(() => countItems('not an array' as any)).toThrow('Invalid input');
    });
  });

  describe('Input validation', () => {
    it('should validate object with all required fields', () => {
      const data = { field1: 'value1', field2: 'value2' };
      const result = validateInput(data, ['field1', 'field2']);

      expect(result).toBe(true);
    });

    it('should reject object with missing fields', () => {
      const data = { field1: 'value1' };
      const result = validateInput(data, ['field1', 'field2']);

      expect(result).toBe(false);
    });

    it('should reject non-object input', () => {
      const result = validateInput('not an object', ['field1']);
      expect(result).toBe(false);
    });
  });
});
