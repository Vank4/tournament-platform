/**
 * Tailwind CSS Theme Configuration Extension
 * Tái sử dụng trực tiếp trong tailwind.config.js của operator_web và admin_web
 */

module.exports = {
  theme: {
    extend: {
      colors: {
        surface: {
          z0: '#0B0E14',
          z1: '#121721',
          z2: '#1C2333',
          border: '#263045',
          'border-active': '#38BDF8',
        },
        primary: {
          cyan: '#00F2FE',
        },
        secondary: {
          violet: '#8B5CF6',
        },
        state: {
          open: '#6366F1',
          warning: '#F59E0B',
          success: '#10B981',
          live: '#06B6D4',
          provisional: '#A855F7',
          danger: '#EF4444',
        },
        gold: {
          winner: '#FBBF24',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'Space Grotesk', 'monospace'],
      },
      borderRadius: {
        sm: '8px',
        md: '12px',
        lg: '16px',
      },
    },
  },
};
