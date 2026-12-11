import React from 'react';
import { businessInfo } from '../assetsConfig';
import { callUrl, Icon, mapUrl, Reveal, whatsappUrl } from '../site/ui';

const socials = [
  ['Instagram', businessInfo.socials.instagram],
  ['YouTube', businessInfo.socials.youtube],
  ['LinkedIn', businessInfo.socials.linkedin],
];

export const Footer: React.FC = () => (
  <footer id="contact" className="sd-footer">
    <div className="sd-wrap">
      <Reveal className="sd-cta">
        <h2>Ready to create something extraordinary?</h2>
        <div>
          <a href={callUrl} className="sd-btn sd-btn-light sd-btn-lg"><Icon name="phone" />+91 {businessInfo.phone}</a>
          <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="sd-btn sd-btn-glass sd-btn-lg"><Icon name="chat" />WhatsApp</a>
        </div>
      </Reveal>

      <div className="sd-contacts">
        <a href={mapUrl} target="_blank" rel="noopener noreferrer"><Icon name="pin" /><span><strong>Visit the store</strong>{businessInfo.address}</span></a>
        <a href={callUrl}><Icon name="phone" /><span><strong>Call</strong>+91 {businessInfo.phone}</span></a>
        <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer"><Icon name="chat" /><span><strong>WhatsApp</strong>+91 {businessInfo.whatsapp}</span></a>
        <a href={`mailto:${businessInfo.email}`}><Icon name="mail" /><span><strong>Email</strong>{businessInfo.email}</span></a>
      </div>

      <div className="sd-footer-end">
        <p>© {new Date().getFullYear()} {businessInfo.name}</p>
        <p>{socials.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noopener noreferrer">{label}</a>)}</p>
      </div>
    </div>
  </footer>
);
