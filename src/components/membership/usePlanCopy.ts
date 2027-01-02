'use client';

import { useTranslations } from 'next-intl';
import { benefitValues, type MembershipPlan, type PlanBenefitId } from '@/lib/membershipPlans';

/** Title and plan-specific value text for each membership benefit. */
export function usePlanCopy() {
  const t = useTranslations('plans');
  return {
    t,
    benefitTitle: (id: PlanBenefitId) => t(`benefit.${id}.title`),
    benefitValue: (plan: MembershipPlan, id: PlanBenefitId) => {
      const v = benefitValues(plan);
      if (id === 'beachDays' && plan.beachDays === null) return t('benefit.beachDays.valueUnlimited');
      if (id === 'guestDays' && plan.beachDays === null) return t('benefit.guestDays.valueSeparate', v);
      return t(`benefit.${id}.value`, v);
    },
  };
}
