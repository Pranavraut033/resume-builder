/**
 * A `sidebarFill: "solid"` sidebar is painted by a separate fixed,
 * full-page-height View (`key="sidebar-fill"`) in PDFTemplateEngine. For
 * `sidebarSide: "right"` (infographic) it must sit against the right page
 * edge, not the left. Inspects the engine's element tree (PDFTemplateEngine
 * has no hooks, so it can be called as a plain function).
 */
import React from "react";
import { describe, expect, it } from "vitest";

import { TEMPLATE_CONFIG } from "@/components/job-v2/engine/templates";
import { PDFTemplateEngine } from "@/lib/pdf/PDFTemplateEngine";
import { getPagePt, resolvePDFCustomization } from "@/lib/pdf/resolveStyles";
import {
  DEFAULT_CUSTOMIZATION,
  SanitizedCustomization,
  TemplateType,
} from "@/types/customization";

import { fixture } from "./parityFixture";

type FillStyle = {
  left?: number;
  right?: number;
  width?: number;
  height?: number;
  position?: string;
  backgroundColor?: string;
};

function findByKey(
  node: React.ReactNode,
  key: string
): React.ReactElement<{ style?: FillStyle }> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findByKey(child, key);
      if (hit) return hit;
    }
    return null;
  }
  if (!React.isValidElement(node)) return null;
  if (node.key === key)
    return node as React.ReactElement<{ style?: FillStyle }>;
  return findByKey(
    (node.props as { children?: React.ReactNode }).children,
    key
  );
}

function sidebarFillFor(id: TemplateType) {
  const customization = {
    ...DEFAULT_CUSTOMIZATION,
    template: id,
    fontFamily: "Helvetica",
  } as SanitizedCustomization;
  const styles = resolvePDFCustomization(customization);
  const tree = PDFTemplateEngine({
    resume: fixture,
    styles,
    config: TEMPLATE_CONFIG[id]!,
  }) as React.ReactNode;
  return {
    fill: findByKey(tree, "sidebar-fill")?.props.style,
    styles,
  };
}

describe("solid sidebar fill honours sidebarSide", () => {
  it("infographic paints the fill against the right page edge", () => {
    const { fill, styles } = sidebarFillFor("infographic");
    const { w, h } = getPagePt(styles.pageFormat);
    expect(fill).toBeDefined();
    expect(fill?.position).toBe("absolute");
    expect(fill?.right).toBe(0);
    expect(fill?.left).toBeUndefined();
    expect(fill?.width).toBeCloseTo(0.3 * w);
    expect(fill?.height).toBe(h);
    expect(fill?.backgroundColor).toBe(styles.primaryColor);
  });

  it("tech-sidebar (left sidebar) still paints the fill at the left edge", () => {
    const { fill } = sidebarFillFor("tech-sidebar");
    expect(fill).toBeDefined();
    expect(fill?.left).toBe(0);
    expect(fill?.right).toBeUndefined();
  });
});
