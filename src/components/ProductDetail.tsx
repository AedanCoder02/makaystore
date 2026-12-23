'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Product } from '@/lib/mockData';
import ProductModel3D from '@/components/ProductModel3D';
import VariantSelector from '@/components/VariantSelector';
import QuantitySelector from '@/components/QuantitySelector';
import RelatedProducts from '@/components/RelatedProducts';
import ProductReviewsSection from '@/components/ProductReviewsSection';
import { useCart } from '@/hooks/useCart';
import '@/styles/product-detail.css';

interface Props {
  product: Product;
}

import { membershipPrice } from '@/lib/pricing';
import { PLAN_BY_PRODUCT, PLAN_BENEFIT_IDS, planHasBenefit } from '@/lib/membershipPlans';
import { usePlanCopy } from '@/components/membership/usePlanCopy';
import { useSiteContent } from '@/components/providers/SiteContentProvider';

export default function ProductDetail({ product }: Props) {
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [addedToCart, setAddedToCart] = useState(false);
  const [viewMode, setViewMode] = useState<'photo' | '3d'>('photo');
  const plan = PLAN_BY_PRODUCT[product.id];
  const [membershipDuration, setMembershipDuration] = useState<string>(plan?.defaultDuration ?? 'anual');
  const t = useTranslations('storefront');
  const { t: tp, benefitTitle, benefitValue } = usePlanCopy();
  const isMembership = !!plan;
  const planDurations = plan ? (['mensual', 'anual'] as const).filter(d => plan.prices[d] !== undefined) : [];

  const { text } = useSiteContent();
  const addToCartLabel = text('page:product-detail:content:addToCart');
  const reviewsTitle   = text('page:product-detail:content:reviewsTitle');
  const relatedTitle   = text('page:product-detail:content:relatedTitle');

  const currentVariant = product.variants[selectedVariant];
  const basePrice = currentVariant?.price ?? product.price;
  const displayPrice = isMembership
    ? (membershipPrice(product.id, membershipDuration) ?? basePrice)
    : basePrice;
  const stock = product.stock;

  const { addToCart } = useCart();

  const handleAddToCart = () => {
    addToCart({
      productId: product.id,
      variantId: currentVariant?.id ?? product.id,
      quantity: selectedQuantity,
      price: displayPrice,
      title: product.title,
      category: product.category,
      ...(isMembership ? { duration: membershipDuration } : {}),
    });
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 2000);
  };

  return (
    <div className="product-detail-page">
      <div className="product-detail-container">
        {/* Left column: viewer with photo/3D toggle */}
        <div className="product-detail-left">
          <div className="pd-viewer-toggle">
            <button className={`pd-toggle-btn${viewMode === 'photo' ? ' active' : ''}`} onClick={() => setViewMode('photo')}>Photo</button>
            <button className={`pd-toggle-btn${viewMode === '3d' ? ' active' : ''}`} onClick={() => setViewMode('3d')}>3D</button>
          </div>

          <div className="pd-viewer-area">
            {viewMode === 'photo' ? (
              <div className="pd-photo-view">
                <img
                  src={product.image}
                  alt={product.title}
                  className="pd-product-image"
                  onError={e => { (e.target as HTMLImageElement).src = '/images/product-tshirt.jpg'; }}
                />
              </div>
            ) : (
              <ProductModel3D />
            )}
          </div>
        </div>

        {/* Right column: Info & CTA */}
        <div className="product-detail-right">
          <div className="product-header">
            <h1>{product.title}</h1>
            <p className="product-sku">{t('sku')}: {product.sku}</p>
          </div>

          <div className="product-description">
            {plan ? <p><strong>{tp(`plan.${plan.key}.tagline`)}</strong></p> : null}
            <p>{product.description}</p>
            {plan && (
              <ul className="pd-plan-benefits">
                {PLAN_BENEFIT_IDS.filter(id => planHasBenefit(plan, id)).map(id => (
                  <li key={id}><span>{benefitTitle(id)}</span>{benefitValue(plan, id)}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="product-price">
            <span className="price-label">{t('price')}</span>
            <span className="price-value">${displayPrice.toFixed(2)}</span>
          </div>

          {!isMembership && (
            <>
              <VariantSelector
                variants={product.variants}
                selectedVariant={selectedVariant}
                onChange={setSelectedVariant}
                stock={stock}
              />

              <QuantitySelector
                maxQuantity={Math.max(1, stock)}
                selectedQuantity={selectedQuantity}
                onChange={setSelectedQuantity}
              />
            </>
          )}

          {plan && planDurations.length > 1 && (
            <div className="membership-duration-selector">
              {planDurations.map(d => (
                <button
                  key={d}
                  type="button"
                  className={`duration-btn${membershipDuration === d ? ' active' : ''}`}
                  onClick={() => setMembershipDuration(d)}
                >
                  {tp(`duration.${d}`)}
                  <span className="duration-price">${(plan.prices[d] ?? 0).toFixed(0)}</span>
                </button>
              ))}
            </div>
          )}
          {plan && (
            <p className="pd-plan-note">
              {membershipDuration === 'mensual'
                ? tp('monthlyNote', { total: (plan.prices.mensual ?? 0) * 12 })
                : tp('oneTime')}
            </p>
          )}

          <button className="add-to-cart-btn" onClick={handleAddToCart} disabled={stock === 0}>
            {stock === 0 ? t('outOfStock') : (addToCartLabel || t('addToCart'))}
          </button>

          {addedToCart && (
            <div className="toast-success" role="status" aria-live="polite">
              ✓ {t('addedToCart')}
            </div>
          )}
        </div>
      </div>

      <RelatedProducts
        currentProductId={product.id}
        category={product.category}
        titleOverride={relatedTitle || undefined}
      />

      <ProductReviewsSection titleOverride={reviewsTitle || undefined} />
    </div>
  );
}
