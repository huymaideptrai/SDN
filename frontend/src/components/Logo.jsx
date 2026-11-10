// SDN Enterprise Controller — Brand Logos
// Thiết kế: Tam giác chuyển mạch mạng Topology (3 Switch tại 3 góc: s1, s2, s3)

// Mẫu chính: Tam giác liên kết Trunk với 3 Switch Open vSwitch tại 3 đỉnh và Lõi Controller ở trung tâm
export const Logo = ({ size = 28, className = '' }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
    >
        <defs>
            <linearGradient id="tri-trunk" x1="8" y1="8" x2="32" y2="30" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38bdf8" />
                <stop offset="0.5" stopColor="#0ea5e9" />
                <stop offset="1" stopColor="#10b981" />
            </linearGradient>
        </defs>

        {/* Khung viền kỹ thuật bên ngoài */}
        <rect x="1.5" y="1.5" width="37" height="37" rx="8" fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth="1.2" />

        {/* 3 cạnh tam giác đại diện cho 3 đường Trunk Links (s1-s2, s1-s3, s3-s2) */}
        <polygon
            points="20,9 31.5,29 8.5,29"
            stroke="url(#tri-trunk)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            fill="none"
        />

        {/* Các kênh điều khiển OpenFlow 1.3 nối từ 3 Switch hội tụ về Controller */}
        <path d="M20 9L20 22M31.5 29L20 22M8.5 29L20 22" stroke="var(--border-strong)" strokeWidth="1.2" strokeDasharray="2 2" />
        
        {/* Nút điều khiển trung tâm (Ryu Controller / SDN Brain) */}
        <circle cx="20" cy="22" r="2.4" fill="#10b981" />
        <circle cx="20" cy="22" r="1" fill="#ffffff" />

        {/* Switch 3 (Đỉnh trên: Switch lõi / dự phòng s3) */}
        <g transform="translate(20, 9)">
            <rect x="-6.5" y="-5" width="13" height="10" rx="2.5" fill="var(--surface)" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M-3.5 -1.2h7M1.5 -2.8l1.8 1.6-1.8 1.6" stroke="#38bdf8" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3.5 1.2h-7M-1.5 2.8l-1.8-1.6 1.8-1.6" stroke="#38bdf8" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Switch 1 (Góc dưới trái: Switch s1) */}
        <g transform="translate(8.5, 29)">
            <rect x="-6.5" y="-5" width="13" height="10" rx="2.5" fill="var(--surface)" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M-3.5 -1.2h7M1.5 -2.8l1.8 1.6-1.8 1.6" stroke="#38bdf8" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3.5 1.2h-7M-1.5 2.8l-1.8-1.6 1.8-1.6" stroke="#38bdf8" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Switch 2 (Góc dưới phải: Switch s2) */}
        <g transform="translate(31.5, 29)">
            <rect x="-6.5" y="-5" width="13" height="10" rx="2.5" fill="var(--surface)" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M-3.5 -1.2h7M1.5 -2.8l1.8 1.6-1.8 1.6" stroke="#38bdf8" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3.5 1.2h-7M-1.5 2.8l-1.8-1.6 1.8-1.6" stroke="#38bdf8" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
    </svg>
);

// Mẫu biến thể: Switch dạng tròn (Circular Switch Badges) tại 3 góc tam giác
export const LogoCircularSwitches = ({ size = 28, className = '' }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
    >
        <defs>
            <linearGradient id="tri-circ-trunk" x1="8" y1="8" x2="32" y2="30" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38bdf8" />
                <stop offset="1" stopColor="#0ea5e9" />
            </linearGradient>
        </defs>

        <rect x="1.5" y="1.5" width="37" height="37" rx="8" fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth="1.2" />

        <polygon
            points="20,9 31.5,29 8.5,29"
            stroke="url(#tri-circ-trunk)"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="none"
        />

        <circle cx="20" cy="22" r="2.2" fill="#10b981" />

        {/* 3 switch dạng badge tròn tại 3 góc */}
        <g transform="translate(20, 9)">
            <circle cx="0" cy="0" r="5.2" fill="var(--surface)" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M-2.5 0h5M1 -1.5l1.5 1.5-1.5 1.5" stroke="#38bdf8" strokeWidth="0.9" />
        </g>
        <g transform="translate(8.5, 29)">
            <circle cx="0" cy="0" r="5.2" fill="var(--surface)" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M-2.5 0h5M1 -1.5l1.5 1.5-1.5 1.5" stroke="#38bdf8" strokeWidth="0.9" />
        </g>
        <g transform="translate(31.5, 29)">
            <circle cx="0" cy="0" r="5.2" fill="var(--surface)" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M-2.5 0h5M1 -1.5l1.5 1.5-1.5 1.5" stroke="#38bdf8" strokeWidth="0.9" />
        </g>
    </svg>
);

export default Logo;
