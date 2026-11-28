import {
  Accessibility, AtSign, Baby, Bus, Cake, Calendar, Camera, Car, Check, Clock, Coffee, Crown, Flame, Gem, Gift, Globe, Heart, Info, Mail,
  MapPin, MessageCircle, Moon, Music, Music2, ParkingCircle, Phone, Play, Shirt, Smartphone, Sparkles, Star, Sun, ThumbsUp, Ticket, Users, Utensils, X,
  type LucideIcon,
} from "lucide-react";
import type { SITE_ICONS, SOCIAL_NETWORKS } from "@/lib/site-engine/site-schemas";

/** Bibliothèque fermée de pictogrammes (`SITE_ICONS`) : jamais un nom d'icône libre. */
const ICONS: Record<(typeof SITE_ICONS)[number], LucideIcon> = {
  shirt: Shirt, gem: Gem, users: Users, camera: Camera, check: Check, x: X, star: Star, heart: Heart, music: Music, utensils: Utensils,
  coffee: Coffee, cake: Cake, gift: Gift, calendar: Calendar, clock: Clock, "map-pin": MapPin, car: Car, bus: Bus, "parking-circle": ParkingCircle,
  accessibility: Accessibility, baby: Baby, ticket: Ticket, phone: Phone, mail: Mail, info: Info, sparkles: Sparkles, sun: Sun, moon: Moon, flame: Flame, crown: Crown,
};

export default function SiteIcon({ name, className = "size-5" }: { readonly name: (typeof SITE_ICONS)[number]; readonly className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden="true" />;
}

/** Réseaux (`SOCIAL_NETWORKS`) : pictogrammes génériques, le libellé de la tuile nomme le réseau. */
const NETWORK_ICONS: Record<(typeof SOCIAL_NETWORKS)[number], LucideIcon> = {
  instagram: Camera, youtube: Play, facebook: ThumbsUp, tiktok: Music2, whatsapp: MessageCircle, x: AtSign, web: Globe, application: Smartphone,
};

export function NetworkIcon({ name, className = "size-5" }: { readonly name: (typeof SOCIAL_NETWORKS)[number]; readonly className?: string }) {
  const Icon = NETWORK_ICONS[name];
  return <Icon className={className} aria-hidden="true" />;
}
