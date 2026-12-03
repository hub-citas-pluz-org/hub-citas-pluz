/* Fondo del inicio de sesión: torre eléctrica al atardecer con ondas azules, dibujado en SVG
 * (sin fotos con licencia). Si existe public/brand/login-bg.jpg, se muestra esa foto encima. */
import { useState } from 'react';

export function LoginBackdrop() {
  const [photo, setPhoto] = useState(true);
  return (
    <>
      <svg className="login-bg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0E1F40" />
            <stop offset=".45" stopColor="#2B4E8F" />
            <stop offset=".72" stopColor="#C98B7A" />
            <stop offset=".86" stopColor="#F2B46B" />
          </linearGradient>
          <radialGradient id="sun" cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="#FFE3A3" />
            <stop offset=".55" stopColor="#F8C26A" stopOpacity=".85" />
            <stop offset="1" stopColor="#F2B46B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#sky)" />
        <circle cx="1060" cy="640" r="170" fill="url(#sun)" />
        <circle cx="1060" cy="640" r="62" fill="#FFE7B0" opacity=".9" />
        {/* Cables */}
        <g fill="none" stroke="#0B1733" strokeWidth="2" opacity=".75">
          <path d="M-20 300 Q 260 360 520 318 T 1110 300 T 1460 330" />
          <path d="M-20 340 Q 260 400 520 356 T 1110 338 T 1460 368" />
          <path d="M-20 380 Q 260 440 520 394 T 1110 376 T 1460 406" />
        </g>
        {/* Torre de alta tensión (silueta) */}
        <g fill="none" stroke="#0B1733" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
          <path d="M1060 210 L1010 760 M1060 210 L1110 760" />
          <path d="M960 300 H1160 M975 340 H1145 M990 380 H1130" />
          <path d="M1040 300 L1080 340 L1040 380 L1085 470 L1030 560 L1095 660 L1020 760" />
          <path d="M1080 300 L1040 340 L1080 380 L1035 470 L1090 560 L1025 660 L1100 760" />
          <path d="M1060 170 V210" />
        </g>
        <g fill="none" stroke="#0B1733" strokeWidth="4" opacity=".55">
          <path d="M330 340 L300 700 M330 340 L360 700 M270 380 H390 M280 410 H380 M318 380 L345 470 L310 560 L350 700 M342 380 L315 470 L350 560 L310 700" />
        </g>
        {/* Ondas azules */}
        <path d="M0 640 C 240 580 420 700 720 650 S 1200 560 1440 620 V900 H0Z" fill="#2B4E8F" opacity=".85" />
        <path d="M0 700 C 260 650 520 760 820 710 S 1240 640 1440 690 V900 H0Z" fill="#1F3C73" opacity=".92" />
        <path d="M0 770 C 300 730 560 820 900 780 S 1280 730 1440 760 V900 H0Z" fill="#162D59" />
        <path d="M0 830 C 320 800 640 870 980 840 S 1300 800 1440 820 V900 H0Z" fill="#0E1F40" />
        <path d="M0 700 C 260 650 520 760 820 710 S 1240 640 1440 690" fill="none" stroke="#CFD9E9" strokeOpacity=".35" strokeWidth="2" />
      </svg>
      {photo ? <img className="login-photo" src="brand/login-bg.jpg" alt="" onError={() => setPhoto(false)} /> : null}
    </>
  );
}
