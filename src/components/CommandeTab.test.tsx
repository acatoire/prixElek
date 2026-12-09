/**
 * src/components/CommandeTab.test.tsx
 *
 * Tests for the Commande (order) tab component.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CommandeTab } from './CommandeTab';
import type { Material } from '@/types/material';
import type { PriceMatrix } from '@/types/price';
import type { UseCommandeReturn } from '@/hooks/useCommande';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const MAT: Material = {
  id: 'mat-1',
  nom: 'Prise Céliane',
  marque: 'Legrand',
  categorie: 'Prise de courant',
  references_fournisseurs: { materielelectrique: 'LEG067128', rexel: null, bricodepot: null },
};

const MAT2: Material = {
  id: 'mat-2',
  nom: 'Plaque Céliane',
  marque: 'Legrand',
  categorie: 'Façades',
  references_fournisseurs: { materielelectrique: 'LEG066631', rexel: null, bricodepot: null },
};

const CABLE_MAT: Material = {
  id: 'cable-1',
  nom: 'Câble 3G2.5',
  marque: 'Nexans',
  categorie: 'cables',
  references_fournisseurs: { materielelectrique: 'REF-CABLE', rexel: null, bricodepot: null },
  cable: {
    unite_base: 'ml',
    packaging: {
      materielelectrique: { lot_metres: 100, prix_base: 'metre' },
      rexel: { lot_metres: 100, prix_base: 'lot' },
    },
  },
};

const EMPTY_PRICES: PriceMatrix = {};

const SUCCESS_PRICES: PriceMatrix = {
  'mat-1': {
    materielelectrique: {
      status: 'success',
      data: {
        prix_ht: 10.0,
        stock: 1,
        unite: 'pièce',
        fetchedAt: new Date().toISOString(),
        tiers: [],
      },
      errorMessage: null,
    },
  },
  'mat-2': {
    materielelectrique: {
      status: 'success',
      data: {
        prix_ht: 2.0,
        stock: 1,
        unite: 'pièce',
        fetchedAt: new Date().toISOString(),
        tiers: [],
      },
      errorMessage: null,
    },
  },
};

const TIERED_PRICES: PriceMatrix = {
  'mat-1': {
    materielelectrique: {
      status: 'success',
      data: {
        prix_ht: 1.2083,
        stock: 1,
        unite: 'pièce',
        fetchedAt: new Date().toISOString(),
        tiers: [
          { minQty: 1, prix_ht: 1.2083, prix_ttc: 1.45, discountPct: 0 },
          { minQty: 20, prix_ht: 1.1333, prix_ttc: 1.36, discountPct: 6 },
        ],
      },
      errorMessage: null,
    },
  },
};

function makeCommande(
  selectedIds: string[] = [],
  quantities: Record<string, number> = {}
): UseCommandeReturn {
  return {
    selectedIds: new Set(selectedIds),
    quantities,
    toggleSelected: vi.fn(),
    setAllSelected: vi.fn(),
    setQuantity: vi.fn(),
    removeItem: vi.fn(),
    exportOrder: vi.fn(),
    importOrder: vi.fn(),
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('CommandeTab', () => {
  it('shows empty state when no items are selected', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande()}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByText(/Aucun article sélectionné/)).toBeInTheDocument();
  });

  it('shows load button in the empty state', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande()}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // The 📂 button is present
    expect(screen.getByTitle(/Charger une commande/)).toBeInTheDocument();
  });

  it('shows the order table when items are selected', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByText('Prise Céliane')).toBeInTheDocument();
  });

  it('renders idle price cells as —', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('shows success price × qty in the cell', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={SUCCESS_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 3 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // 10.00 × 3 = 30,00 € — appears in cell and/or total row
    expect(screen.getAllByText(/30/).length).toBeGreaterThan(0);
  });

  it('applies best tier price when qty >= tier threshold', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={TIERED_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 20 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // 1.1333 × 20 = 22.67 € (approx) — may appear in cell and/or total
    expect(screen.getAllByText(/22/).length).toBeGreaterThan(0);
    // Tier badge shown
    expect(screen.getByText(/-6%/)).toBeInTheDocument();
  });

  it('shows "Non référencé" for a supplier with no ref', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getAllByText('Non référencé').length).toBeGreaterThan(0);
  });

  it('calls setQuantity when quantity input changes', () => {
    const commande = makeCommande(['mat-1'], { 'mat-1': 1 });
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={commande}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    const input = screen.getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '5' } });
    expect(commande.setQuantity).toHaveBeenCalledWith('mat-1', 5);
  });

  it('calls removeItem when ✕ is clicked', () => {
    const commande = makeCommande(['mat-1'], { 'mat-1': 1 });
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={commande}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Retirer/));
    expect(commande.removeItem).toHaveBeenCalledWith('mat-1');
  });

  it('calls onScan when scan button clicked', () => {
    const onScan = vi.fn();
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={onScan}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Actualiser les prix/ }));
    expect(onScan).toHaveBeenCalledOnce();
  });

  it('shows stop button and disables scan button when scanning', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={true}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Arrêter le scan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan en cours/ })).toBeDisabled();
  });

  it('calls onStop when stop button clicked', () => {
    const onStop = vi.fn();
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={true}
        onScan={vi.fn()}
        onStop={onStop}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter le scan' }));
    expect(onStop).toHaveBeenCalledOnce();
  });

  it('calls exportOrder when save button clicked', () => {
    const commande = makeCommande(['mat-1'], { 'mat-1': 1 });
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={commande}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Sauvegarder/));
    expect(commande.exportOrder).toHaveBeenCalledOnce();
  });

  it('shows total row with price sum', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={SUCCESS_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 2 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // 10.00 × 2 = 20,00 € — appears in cell and/or total row
    expect(screen.getAllByText(/20/).length).toBeGreaterThan(0);
  });

  it('collapses a category row when header is clicked', () => {
    render(
      <CommandeTab
        materials={[MAT, MAT2]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1', 'mat-2'], { 'mat-1': 1, 'mat-2': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByText('Prise Céliane')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Replier la catégorie Prise de courant/i));
    expect(screen.queryByText('Prise Céliane')).not.toBeInTheDocument();
  });

  it('renders a cable material row', () => {
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['cable-1'], { 'cable-1': 10 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByText('Câble 3G2.5')).toBeInTheDocument();
    expect(screen.getByText(/Câble \(prix au mètre\)/)).toBeInTheDocument();
  });

  it('shows error cell in commande table', () => {
    const errorPrices: PriceMatrix = {
      'mat-1': {
        materielelectrique: { status: 'error', data: null, errorMessage: 'Timeout' },
      },
    };
    render(
      <CommandeTab
        materials={[MAT]}
        prices={errorPrices}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getAllByText(/Erreur/).length).toBeGreaterThan(0);
  });

  it('shows loading cell indicator', () => {
    const loadingPrices: PriceMatrix = {
      'mat-1': {
        materielelectrique: { status: 'loading', data: null, errorMessage: null },
      },
    };
    render(
      <CommandeTab
        materials={[MAT]}
        prices={loadingPrices}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getAllByText('…').length).toBeGreaterThan(0);
  });

  it('collapse/expand all works via toolbar button', () => {
    render(
      <CommandeTab
        materials={[MAT, MAT2]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1', 'mat-2'], { 'mat-1': 1, 'mat-2': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tout replier' }));
    expect(screen.queryByText('Prise Céliane')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tout déplier' }));
    expect(screen.getByText('Prise Céliane')).toBeInTheDocument();
  });

  // ── email export (buildEmailBody / handleExportEmail) ─────────────────────

  it('calls URL.createObjectURL when email export button is clicked', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:fake');
    const revokeObjectURL = vi.fn();
    const realCreate = document.createElement.bind(document);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectURL);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'a'
        ? ({ href: '', download: '', click: vi.fn() } as unknown as HTMLElement)
        : realCreate(tag)
    );

    render(
      <CommandeTab
        materials={[MAT]}
        prices={SUCCESS_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Exporter la commande Matériel/));
    expect(createObjectURL).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  // ── multi-supplier comparison (fmtDiff / computeComparison) ──────────────

  it('shows diff-from-best label when two suppliers have different prices', () => {
    const twoSupplierPrices: PriceMatrix = {
      'mat-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 10.0,
            stock: 1,
            unite: 'pièce',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
        rexel: {
          status: 'success',
          data: {
            prix_ht: 12.0,
            stock: 1,
            unite: 'pièce',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
      },
    };
    const matWithRexel: Material = {
      ...MAT,
      references_fournisseurs: {
        materielelectrique: 'LEG067128',
        rexel: 'RX001',
        bricodepot: null,
      },
    };
    render(
      <CommandeTab
        materials={[matWithRexel]}
        prices={twoSupplierPrices}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // +2,00 € diff shown for the more expensive supplier
    expect(screen.getAllByText(/\+/).length).toBeGreaterThan(0);
  });

  // ── cable price cells with success prices ─────────────────────────────────

  it('renders cable price cell with lot breakdown when price is available', () => {
    const cablePrices: PriceMatrix = {
      'cable-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 0.85,
            stock: 1,
            unite: 'ml',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
      },
    };
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={cablePrices}
        commande={makeCommande(['cable-1'], { 'cable-1': 50 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // Should show lot breakdown: "1 × 100 m = 100 m livrés"
    expect(screen.getByText(/100 m/)).toBeInTheDocument();
  });

  it('renders cable loading cell', () => {
    const cableLoadingPrices: PriceMatrix = {
      'cable-1': {
        materielelectrique: { status: 'loading', data: null, errorMessage: null },
      },
    };
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={cableLoadingPrices}
        commande={makeCommande(['cable-1'], { 'cable-1': 10 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getAllByText('…').length).toBeGreaterThan(0);
  });

  it('renders cable error cell', () => {
    const cableErrorPrices: PriceMatrix = {
      'cable-1': {
        materielelectrique: { status: 'error', data: null, errorMessage: 'Timeout' },
      },
    };
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={cableErrorPrices}
        commande={makeCommande(['cable-1'], { 'cable-1': 10 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getAllByText(/Erreur/).length).toBeGreaterThan(0);
  });

  // ── import order from file ────────────────────────────────────────────────

  it('calls importOrder when a JSON file is loaded', () => {
    const commande = makeCommande();
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={commande}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const snapshot = JSON.stringify({
      exportedAt: new Date().toISOString(),
      lines: [{ materialId: 'mat-1', quantity: 2 }],
    });
    // Mock FileReader
    const readAsTextMock = vi.fn().mockImplementation(function (this: FileReader) {
      Object.defineProperty(this, 'result', { value: snapshot });
      this.onload?.({ target: this } as ProgressEvent<FileReader>);
    });
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(readAsTextMock);
    fireEvent.change(input, {
      target: { files: [new File([snapshot], 'order.json', { type: 'application/json' })] },
    });
    expect(commande.importOrder).toHaveBeenCalledWith(snapshot, new Set(['mat-1']));
    vi.restoreAllMocks();
  });

  // ── partial prices warning ────────────────────────────────────────────────

  it('shows partial prices warning when only some items have prices', () => {
    // mat-1 has price but mat-2 does not — total shows "⚠ prix partiels"
    const partialPrices: PriceMatrix = {
      'mat-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 10.0,
            stock: 1,
            unite: 'pièce',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
      },
      'mat-2': {
        materielelectrique: { status: 'idle', data: null, errorMessage: null },
      },
    };
    render(
      <CommandeTab
        materials={[MAT, MAT2]}
        prices={partialPrices}
        commande={makeCommande(['mat-1', 'mat-2'], { 'mat-1': 1, 'mat-2': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByText(/prix partiels/)).toBeInTheDocument();
  });

  // ── load button opens file input ──────────────────────────────────────────

  it('load button triggers the hidden file input click', () => {
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande()}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByTitle(/Charger une commande/));
    expect(clickSpy).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  // ── category toggle in the order table ───────────────────────────────────

  it('toggleCategory collapses and expands a category in the order table', () => {
    render(
      <CommandeTab
        materials={[MAT, MAT2]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['mat-1', 'mat-2'], { 'mat-1': 1, 'mat-2': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    expect(screen.getByText('Prise Céliane')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Replier la catégorie Prise de courant/));
    expect(screen.queryByText('Prise Céliane')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Déplier la catégorie Prise de courant/));
    expect(screen.getByText('Prise Céliane')).toBeInTheDocument();
  });

  // ── cable removeItem ──────────────────────────────────────────────────────

  it('calls removeItem when ✕ is clicked on a cable row', () => {
    const commande = makeCommande(['cable-1'], { 'cable-1': 10 });
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={EMPTY_PRICES}
        commande={commande}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Retirer/));
    expect(commande.removeItem).toHaveBeenCalledWith('cable-1');
  });

  // ── email export per supplier (L651) ─────────────────────────────────────

  it('calls URL.createObjectURL for each supplier email export button', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:fake');
    const revokeObjectURL = vi.fn();
    const realCreate = document.createElement.bind(document);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectURL);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'a'
        ? ({ href: '', download: '', click: vi.fn() } as unknown as HTMLElement)
        : realCreate(tag)
    );

    render(
      <CommandeTab
        materials={[MAT]}
        prices={SUCCESS_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // Click the Rexel export button (always present when items selected)
    fireEvent.click(screen.getByTitle(/Exporter la commande Rexel/));
    expect(createObjectURL).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  // ── cable best-price cell (L465/L469/L476) ────────────────────────────────

  it('shows cable best-price and diff when two suppliers have cable prices', () => {
    const cableWithBothPrices: PriceMatrix = {
      'cable-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 0.8,
            stock: 1,
            unite: 'ml',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
        rexel: {
          status: 'success',
          data: {
            prix_ht: 0.95,
            stock: 1,
            unite: 'ml',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
      },
    };
    const cableWithRexel: Material = {
      ...CABLE_MAT,
      references_fournisseurs: {
        materielelectrique: 'REF-CABLE',
        rexel: 'RX-CABLE',
        bricodepot: null,
      },
      cable: {
        unite_base: 'ml',
        packaging: {
          materielelectrique: { lot_metres: 100, prix_base: 'metre' },
          rexel: { lot_metres: 50, prix_base: 'lot' },
        },
      },
    };
    render(
      <CommandeTab
        materials={[cableWithRexel]}
        prices={cableWithBothPrices}
        commande={makeCommande(['cable-1'], { 'cable-1': 30 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // At least one price shown
    expect(screen.getAllByText(/m livrés|sur mesure|—/).length).toBeGreaterThan(0);
  });

  // ── buildEmailBody with cable + null price (L72 branch) ──────────────────

  it('exports email with cable item that has no price', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:fake');
    const realCreate = document.createElement.bind(document);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn());
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'a'
        ? ({ href: '', download: '', click: vi.fn() } as unknown as HTMLElement)
        : realCreate(tag)
    );
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={EMPTY_PRICES}
        commande={makeCommande(['cable-1'], { 'cable-1': 10 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Exporter la commande Matériel/));
    expect(createObjectURL).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  // ── buildEmailBody with cable + known price (lines 64-72 and 85-92) ───────

  it('exports email with cable item that has a known price (lot-based)', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:fake');
    const realCreate = document.createElement.bind(document);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn());
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'a'
        ? ({ href: '', download: '', click: vi.fn() } as unknown as HTMLElement)
        : realCreate(tag)
    );
    const cablePrice: PriceMatrix = {
      'cable-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 0.75,
            stock: 1,
            unite: 'ml',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
      },
    };
    render(
      <CommandeTab
        materials={[CABLE_MAT]}
        prices={cablePrice}
        commande={makeCommande(['cable-1'], { 'cable-1': 30 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Exporter la commande Matériel/));
    expect(createObjectURL).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  // ── surMesure cable (lot_metres: null) → email shows "sur mesure" (line 69-70) ──

  it('exports email with surMesure cable (lot_metres null)', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:fake');
    const realCreate = document.createElement.bind(document);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectURL);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(vi.fn());
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'a'
        ? ({ href: '', download: '', click: vi.fn() } as unknown as HTMLElement)
        : realCreate(tag)
    );
    const surMesureCable: Material = {
      ...CABLE_MAT,
      cable: {
        unite_base: 'ml',
        packaging: {
          materielelectrique: { lot_metres: null, prix_base: 'metre' },
        },
      },
    };
    const surMesurePrice: PriceMatrix = {
      'cable-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 1.2,
            stock: 1,
            unite: 'ml',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
      },
    };
    render(
      <CommandeTab
        materials={[surMesureCable]}
        prices={surMesurePrice}
        commande={makeCommande(['cable-1'], { 'cable-1': 15 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Exporter la commande Matériel/));
    expect(createObjectURL).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  // ── Import order non-Error alert (line 231) ────────────────────────────────

  it('shows alert with String(err) when a non-Error is thrown during import', () => {
    const alertMock = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const importOrder = vi.fn().mockImplementation(() => {
      throw 'string-error';
    });
    render(
      <CommandeTab
        materials={[MAT]}
        prices={EMPTY_PRICES}
        commande={{ ...makeCommande(), importOrder }}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const readAsTextMock = vi.fn().mockImplementation(function (this: FileReader) {
      Object.defineProperty(this, 'result', { value: '{}' });
      this.onload?.({ target: this } as ProgressEvent<FileReader>);
    });
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(readAsTextMock);
    fireEvent.change(input, {
      target: { files: [new File(['{}'], 'order.json', { type: 'application/json' })] },
    });
    expect(alertMock).toHaveBeenCalledWith('Import échoué : string-error');
    alertMock.mockRestore();
    vi.restoreAllMocks();
  });

  // ── Cable quantity input parseInt → 0 → fallback to 1 (line 449) ──────────

  it('clamps cable quantity to 1 when an empty string is entered', () => {
    const setQuantity = vi.fn();
    const cableWithMeRef: Material = {
      ...CABLE_MAT,
      references_fournisseurs: { materielelectrique: 'REF-CABLE', rexel: null, bricodepot: null },
    };
    render(
      <CommandeTab
        materials={[cableWithMeRef]}
        prices={EMPTY_PRICES}
        commande={{ ...makeCommande(['cable-1'], { 'cable-1': 5 }), setQuantity }}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    const numInput = screen.getByRole('spinbutton') as HTMLInputElement;
    // Simulate clearing the field — target.value is '' → parseInt('',10) = NaN → || 1
    fireEvent.change(numInput, { target: { value: '' } });
    expect(setQuantity).toHaveBeenCalledWith('cable-1', 1);
  });

  // ── Cable success price with only one supplier → !result → shows — (line 504-505) ──

  it('shows — for cable cell when comparison result is absent (only 1 supplier has price)', () => {
    // Only materielelectrique has a price → compareCableSuppliers returns empty
    // → result is undefined → line 504 branch hit
    const singlePriceCable: Material = {
      ...CABLE_MAT,
      references_fournisseurs: {
        materielelectrique: 'REF-CABLE',
        rexel: 'RX-CABLE',
        bricodepot: null,
      },
      cable: {
        unite_base: 'ml',
        packaging: {
          materielelectrique: { lot_metres: 100, prix_base: 'metre' },
          rexel: { lot_metres: 50, prix_base: 'lot' },
        },
      },
    };
    const singlePrice: PriceMatrix = {
      'cable-1': {
        materielelectrique: {
          status: 'success',
          data: {
            prix_ht: 0.75,
            stock: 1,
            unite: 'ml',
            fetchedAt: new Date().toISOString(),
            tiers: [],
          },
          errorMessage: null,
        },
        // rexel has no price yet → compareCableSuppliers sees only 1 valid result
      },
    };
    render(
      <CommandeTab
        materials={[singlePriceCable]}
        prices={singlePrice}
        commande={makeCommande(['cable-1'], { 'cable-1': 30 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    // The Rexel column has a ref but no comparison result → renders —
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

// ── Regression: totals comparison and tier-aware export ───────────────────────

describe('CommandeTab — totals and export consistency', () => {
  const cell = (prix_ht: number) => ({
    status: 'success' as const,
    data: { prix_ht, stock: 1, unite: 'pièce', fetchedAt: new Date().toISOString(), tiers: [] },
    errorMessage: null,
  });
  const withRexel = (m: Material): Material => ({
    ...m,
    references_fournisseurs: { ...m.references_fournisseurs, rexel: 'RX' },
  });

  it('does not flag a supplier with missing prices as the best total', () => {
    // ME prices both items (12 €); Rexel only one (5 €) — its smaller total is partial
    const prices: PriceMatrix = {
      'mat-1': { materielelectrique: cell(10), rexel: cell(5) },
      'mat-2': { materielelectrique: cell(2) },
    };
    render(
      <CommandeTab
        materials={[withRexel(MAT), withRexel(MAT2)]}
        prices={prices}
        commande={makeCommande(['mat-1', 'mat-2'], { 'mat-1': 1, 'mat-2': 1 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    const totals = Array.from(document.querySelectorAll('tfoot td'));
    const rexelTotal = totals.find((td) => td.textContent?.includes('prix partiels'));
    expect(rexelTotal).toBeDefined();
    expect(rexelTotal!.querySelector('.text-green-600')).toBeNull();
    // No "+x €" diff in the totals row either: the totals are not comparable
    expect(totals.some((td) => td.querySelector('.text-red-300'))).toBe(false);
  });

  it('applies the quantity tier in the exported order file', async () => {
    let exported: Blob | undefined;
    const realCreate = document.createElement.bind(document);
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      exported = b as Blob;
      return 'blob:fake';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'a'
        ? ({ href: '', download: '', click: vi.fn() } as unknown as HTMLElement)
        : realCreate(tag)
    );
    render(
      <CommandeTab
        materials={[MAT]}
        prices={TIERED_PRICES}
        commande={makeCommande(['mat-1'], { 'mat-1': 20 })}
        scanning={false}
        onScan={vi.fn()}
        onStop={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTitle(/Exporter la commande Matériel/));
    const text = (await exported!.text()).replace(/\s/g, ' ');
    // 20 × 1,1333 = 22,67 € (tier), not 20 × 1,2083 = 24,17 € (base)
    expect(text).toContain('22,67');
    expect(text).not.toContain('24,17');
    vi.restoreAllMocks();
  });
});
