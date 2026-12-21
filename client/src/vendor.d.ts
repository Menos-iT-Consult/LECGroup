declare module 'react-router-dom' {
  import type {
    AnchorHTMLAttributes,
    ComponentType,
    PropsWithChildren,
    ReactNode
  } from 'react';

  export const BrowserRouter: ComponentType<PropsWithChildren>;
  export const Routes: ComponentType<PropsWithChildren>;
  export const Route: ComponentType<{ path?: string; element?: ReactNode }>;
  export const Link: ComponentType<AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }>;
}

declare module 'lucide-react' {
  import type { ForwardRefExoticComponent, RefAttributes, SVGProps } from 'react';

  export type LucideIcon = ForwardRefExoticComponent<
    SVGProps<SVGSVGElement> & {
      size?: number | string;
      color?: string;
      strokeWidth?: number;
      absoluteStrokeWidth?: boolean;
    } & RefAttributes<SVGSVGElement>
  >;

  export const ArrowRight: LucideIcon;
  export const Briefcase: LucideIcon;
  export const CalendarDays: LucideIcon;
  export const CheckCircle2: LucideIcon;
  export const Copy: LucideIcon;
  export const Download: LucideIcon;
  export const Eye: LucideIcon;
  export const EyeOff: LucideIcon;
  export const GraduationCap: LucideIcon;
  export const ImagePlus: LucideIcon;
  export const Landmark: LucideIcon;
  export const LockKeyhole: LucideIcon;
  export const LogOut: LucideIcon;
  export const MapPin: LucideIcon;
  export const Menu: LucideIcon;
  export const MessageSquareText: LucideIcon;
  export const MonitorCheck: LucideIcon;
  export const Search: LucideIcon;
  export const Send: LucideIcon;
  export const Settings: LucideIcon;
  export const Ticket: LucideIcon;
  export const UploadCloud: LucideIcon;
  export const UserCheck: LucideIcon;
  export const Users: LucideIcon;
  export const X: LucideIcon;
}

declare module 'html5-qrcode' {
  export interface Html5QrcodeConfig {
    fps: number;
    qrbox?: number | { width: number; height: number };
  }

  export class Html5Qrcode {
    constructor(elementId: string, verbose?: boolean);
    readonly isScanning: boolean;
    start(
      cameraIdOrConfig: string | MediaTrackConstraints,
      config: Html5QrcodeConfig,
      qrCodeSuccessCallback: (decodedText: string, result: unknown) => void,
      qrCodeErrorCallback?: (errorMessage: string, error: unknown) => void
    ): Promise<void>;
    stop(): Promise<void>;
  }
}
