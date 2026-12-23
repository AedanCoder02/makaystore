'use client';

import { useSiteContent } from '@/components/providers/SiteContentProvider';
import { useTranslations } from 'next-intl';
import { CartItem } from '@/stores/cartStore';

interface Props {
  items: CartItem[];
  totalPrice: number;
  shippingCost: number;
  discount?: number;
  discountPercent?: number;
  showShipping?: boolean;
}

export default function OrderSummaryCheckout({
  items,
  totalPrice,
  shippingCost,
  discount = 0,
  discountPercent = 0,
  showShipping = true,
}: Props) {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const finalTotal = totalPrice - discount + shippingCost;
  const t = useTranslations('checkout');
  const tCart = useTranslations('cart');
  const { text } = useSiteContent();

  return (
    <div className="order-summary-checkout">
      <h2>{text('page:checkout:content:summaryTitle', t('orderSummary'))}</h2>

      <div className="summary-items">
        <p className="summary-label">{tCart('items')} ({itemCount})</p>
        {items.map((item) => (
          <div key={`${item.productId}-${item.variantId}`} className="summary-item-line">
            <span>{item.title} &times; {item.quantity}</span>
            <span>${(item.price * item.quantity).toFixed(2)}</span>
          </div>
        ))}
      </div>

      <div className="summary-row">
        <span>{t('subtotal')}</span>
        <span>${totalPrice.toFixed(2)}</span>
      </div>

      {discount > 0 && (
        <div className="summary-row summary-row--discount">
          <span>{t('memberDiscount', { pct: discountPercent })}</span>
          <span>&minus;${discount.toFixed(2)}</span>
        </div>
      )}

      {showShipping && (
        <div className="summary-row">
          <span>{t('shippingCost')}</span>
          <span>${shippingCost.toFixed(2)}</span>
        </div>
      )}

      <div className="summary-row total">
        <span>{t('total')}</span>
        <span>${finalTotal.toFixed(2)}</span>
      </div>
    </div>
  );
}
