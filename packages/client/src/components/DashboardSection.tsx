/**
 * DashboardSection - a titled block of the dashboard.
 */

import type { ReactNode } from "react";
import { DASHBOARD_STYLES } from "@/config/dashboard";

interface DashboardSectionProps {
  title: string;
  className?: string;
  children: ReactNode;
}

const DashboardSection = ({
  title,
  className,
  children,
}: DashboardSectionProps) => (
  <section className={className}>
    <h2 className={`mb-3 ${DASHBOARD_STYLES.sectionTitle}`}>{title}</h2>
    {children}
  </section>
);

export default DashboardSection;
