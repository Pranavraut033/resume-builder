/**
 * BulletListEditor Component
 * Reusable component for managing lists of items (achievements, technologies, skills, etc.)
 * Supports add, edit, delete operations with inline editing.
 * AI generation happens at the panel level, not field level.
 */

"use client";

import { useState } from "react";

import { Button } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";

interface BulletListEditorProps {
  label: string;
  items: string[];
  onItemsChange: (items: string[]) => void;
  placeholder?: string;
  helpText?: string;
}

export function BulletListEditor({
  label,
  items,
  onItemsChange,
  placeholder = "Add an item and press Enter",
  helpText,
}: BulletListEditorProps) {
  const [newItem, setNewItem] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const handleAddItem = () => {
    if (newItem.trim()) {
      onItemsChange([...items, newItem.trim()]);
      setNewItem("");
    }
  };

  const handleDeleteItem = (index: number) => {
    onItemsChange(items.filter((_, i) => i !== index));
  };

  const handleStartEdit = (index: number) => {
    setEditingIndex(index);
    setEditingValue(items[index]);
  };

  const handleSaveEdit = () => {
    if (editingIndex !== null && editingValue.trim()) {
      const updated = [...items];
      updated[editingIndex] = editingValue.trim();
      onItemsChange(updated);
      setEditingIndex(null);
      setEditingValue("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleAddItem();
    } else if (e.key === "Escape") {
      setNewItem("");
    }
  };

  const handleKeyDownEdit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSaveEdit();
    } else if (e.key === "Escape") {
      setEditingIndex(null);
      setEditingValue("");
    }
  };

  return (
    <div className="space-y-3">
      <label className="text-agent-on-surface block text-sm font-medium">
        {label}
      </label>

      {/* Input for new item */}
      <div className="flex gap-2">
        <input
          type="text"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface caret-agent-primary focus:border-agent-primary focus:ring-agent-primary flex-1 rounded-lg border px-3 py-2 transition-colors duration-150 ease-out focus:ring-2 focus:outline-none"
        />
        <Button
          variant="primary"
          size="sm"
          onClick={handleAddItem}
          disabled={!newItem.trim()}
        >
          <Icon name="plus" className="h-4 w-4" />
        </Button>
      </div>

      {/* List of items */}
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li
              key={index}
              className="group border-agent-outline-variant bg-agent-surface-low flex items-start gap-2 rounded-lg border p-2"
            >
              <Icon
                name="checkCircle"
                className="text-agent-tertiary mt-0.5 h-5 w-5 shrink-0"
              />
              {editingIndex === index ? (
                <input
                  type="text"
                  value={editingValue}
                  onChange={(e) => setEditingValue(e.target.value)}
                  onKeyDown={handleKeyDownEdit}
                  autoFocus
                  className="border-agent-primary bg-agent-surface-lowest text-agent-on-surface flex-1 rounded-lg border px-2 py-1"
                />
              ) : (
                <span className="text-agent-on-surface flex-1 wrap-break-word">
                  {item}
                </span>
              )}
              <div className="flex gap-2 opacity-0 transition-opacity duration-150 ease-out group-hover:opacity-100">
                {editingIndex === index ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleSaveEdit}
                    title="Save"
                    className="hit-area"
                  >
                    <Icon
                      name="check"
                      className="text-agent-tertiary h-4 w-4"
                    />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleStartEdit(index)}
                    title="Edit"
                    className="hit-area"
                  >
                    <Icon
                      name="pencil"
                      className="text-agent-on-surface-variant h-4 w-4"
                    />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteItem(index)}
                  title="Delete"
                  className="hit-area"
                >
                  <Icon name="trash" className="text-agent-error h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {helpText && (
        <p className="text-agent-on-surface-variant text-xs">{helpText}</p>
      )}
    </div>
  );
}
