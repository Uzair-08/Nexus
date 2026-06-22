import { motion } from 'framer-motion';

export default function EmptyState({ icon, title, message, action }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl relative overflow-hidden"
      style={{ background: 'var(--bg-glass-strong)', border: '1px solid var(--border-glass)' }}
    >
      <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ background: 'radial-gradient(circle at center, var(--color-accent) 0%, transparent 60%)' }}></div>
      <div 
        className="w-20 h-20 mb-5 rounded-2xl flex items-center justify-center relative z-10"
        style={{ background: 'linear-gradient(135deg, var(--bg-hover) 0%, var(--bg-main) 100%)', boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.1), 0 8px 16px rgba(0,0,0,0.2)' }}
      >
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="relative z-10" style={{ filter: 'drop-shadow(0 0 8px rgba(255,255,255,0.2))' }}>
           <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="var(--color-accent)" strokeWidth="1.5"/>
           <path d="M16.5 14.5L13.5 11.5L10.5 13.5L7.5 10.5" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
           <path d="M16.5 10.5V14.5H12.5" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div>
      
      <h3 className="text-xl font-bold mb-3 relative z-10 text-main">
        {title}
      </h3>
      
      <p className="text-sm max-w-sm mb-8 relative z-10 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        {message}
      </p>

      {action && (
        <div className="relative z-10">{action}</div>
      )}
    </motion.div>
  );
}
