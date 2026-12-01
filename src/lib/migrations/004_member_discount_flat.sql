-- Member discount is a flat 10% for every paid tier (admin can still change it per tier
-- on Admin > Memberships > Discounts, or per client with discount_override).
UPDATE membership_tier_config SET discount_percent = 10 WHERE tier IN ('bronze', 'silver', 'gold', 'vip');
