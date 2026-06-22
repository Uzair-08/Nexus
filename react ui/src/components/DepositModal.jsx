import { useState } from 'react';
import Modal from './Modal';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';

const CURRENCY_ICONS = {
  USD: '$', EUR: '€', GBP: '£', JPY: '¥', INR: '₹',
  BTC: '₿',   ETH: 'Ξ',   AUD: 'A$', CAD: 'C$', CHF: 'CHF',
  CNY: '¥', HKD: 'HK$', NZD: 'NZ$', SEK: 'kr', KRW: '₩',
  SGD: 'S$', NOK: 'kr', MXN: '$', RUB: '₽', ZAR: 'R',
  TRY: '₺', BRL: 'R$', AED: 'د.إ', SAR: '﷼', MYR: 'RM',
};

export default function DepositModal({ isOpen, onClose, wallet, onSuccess }) {
  const [activeTab, setActiveTab] = useState('CARD');
  const [amount, setAmount] = useState('');
  const [processing, setProcessing] = useState(false);
  const [step, setStep] = useState('INPUT'); // INPUT, OTP, UPI_WAIT, SUCCESS
  const toast = useToast();

  const handleProcessDeposit = async (paymentMethod, paymentDetails) => {
    try {
      await api.deposit(wallet.id, parseFloat(amount), paymentMethod, paymentDetails);
      toast.success('Deposit initiated successfully!');
      setStep('SUCCESS');
      setTimeout(() => {
        onSuccess();
        reset();
      }, 1500);
    } catch (err) {
      toast.error(err.message);
      setProcessing(false);
      setStep('INPUT');
    }
  };

  const handleCardSubmit = (e) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) return toast.error("Enter valid amount");
    setStep('OTP');
  };

  const handleOtpSubmit = (e) => {
    e.preventDefault();
    setProcessing(true);
    setTimeout(() => {
      handleProcessDeposit('CARD', 'Card ending in 4242');
    }, 3000);
  };

  const handleUpiSubmit = (e) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) return toast.error("Enter valid amount");
    setStep('UPI_WAIT');
    setProcessing(true);
    setTimeout(() => {
      handleProcessDeposit('UPI', 'UPI ID: user@okicici');
    }, 4000);
  };

  const handleBankTransferSubmit = (e) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) return toast.error("Enter valid amount");
    setProcessing(true);
    handleProcessDeposit('BANK_TRANSFER', 'Bank Wire Transfer');
  };

  const reset = () => {
    setStep('INPUT');
    setAmount('');
    setProcessing(false);
    onClose();
  };

  if (!wallet) return null;

  return (
    <Modal isOpen={isOpen} onClose={reset} title={`Deposit ${wallet.currency}`}>
      
      {step === 'INPUT' && (
        <div className="space-y-6">
          <div className="flex p-1 rounded-xl" style={{ background: 'var(--bg-glass-hover)' }}>
            {['CARD', 'UPI', 'BANK'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all duration-300 ${activeTab === tab ? 'shadow-sm' : 'hover:opacity-80'}`}
                style={{ 
                  background: activeTab === tab ? '#fcd535' : 'transparent',
                  color: activeTab === tab ? '#0c1117' : '#94a3b8'
                }}
              >
                {tab === 'BANK' ? 'Bank Transfer' : tab}
              </button>
            ))}
          </div>

          <div className="space-y-5">
            <div>
              <label className="block text-xs font-semibold tracking-wider uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>Amount ({wallet.currency})</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold" style={{ color: 'var(--text-muted)' }}>{CURRENCY_ICONS[wallet.currency] || '$'}</span>
                <input 
                  type="number" 
                  value={amount} 
                  onChange={e => setAmount(e.target.value)}
                  className="modal-input-glow pl-10 text-xl font-bold tracking-tight" 
                  placeholder="0.00" 
                  min="1" 
                  step="any"
                />
              </div>
            </div>

            {activeTab === 'CARD' && (
              <form onSubmit={handleCardSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold tracking-wider uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>Card Number</label>
                  <input type="text" className="modal-input-glow font-mono tracking-widest" placeholder="4242 4242 4242 4242" defaultValue="4242 4242 4242 4242" />
                </div>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold tracking-wider uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>Expiry</label>
                    <input type="text" className="modal-input-glow font-mono" placeholder="MM/YY" defaultValue="12/25" />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-semibold tracking-wider uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>CVV</label>
                    <input type="password" className="modal-input-glow font-mono" placeholder="123" defaultValue="123" />
                  </div>
                </div>
                <button type="submit" className="btn-deposit-themed w-full py-3.5 mt-2 text-base">↓ Deposit {amount ? `${amount} ${wallet.currency}` : ''}</button>
              </form>
            )}

            {activeTab === 'UPI' && (
              <form onSubmit={handleUpiSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold tracking-wider uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>UPI ID</label>
                  <input type="text" className="modal-input-glow" placeholder="username@bank" defaultValue="testuser@okicici" />
                </div>
                <button type="submit" className="btn-deposit-themed w-full py-3.5 mt-2 text-base">↓ Send Payment Request</button>
              </form>
            )}

            {activeTab === 'BANK' && (
              <form onSubmit={handleBankTransferSubmit} className="space-y-5">
                <div className="p-5 rounded-xl space-y-3 text-sm font-mono" style={{ background: 'var(--bg-glass-hover)', border: '1px solid var(--border-glass)' }}>
                  <div className="flex justify-between"><span style={{ color: 'var(--text-muted)' }}>Bank Name:</span> <span className="font-semibold">Project Nexus Bank</span></div>
                  <div className="flex justify-between"><span style={{ color: 'var(--text-muted)' }}>Account Name:</span> <span className="font-semibold">{wallet.currency} Custody</span></div>
                  <div className="flex justify-between"><span style={{ color: 'var(--text-muted)' }}>Account No:</span> <span className="font-semibold">000183749281</span></div>
                  <div className="flex justify-between"><span style={{ color: 'var(--text-muted)' }}>Routing/SWIFT:</span> <span className="font-semibold">FTGBUS33</span></div>
                </div>
                <button type="submit" disabled={processing} className="btn-deposit-themed w-full py-3.5 mt-2 text-base">
                  {processing ? 'Processing...' : '↓ I have made the wire transfer'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {step === 'OTP' && (
        <form onSubmit={handleOtpSubmit} className="space-y-8 text-center py-6">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto" style={{ background: 'rgba(252,213,53, 0.15)', color: '#fcd535', filter: 'drop-shadow(0 0 12px rgba(252,213,53,0.4))' }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </div>
          <div>
            <h3 className="text-2xl font-bold mb-2 text-white">3D Secure Verification</h3>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Enter the OTP sent to your registered mobile number ending in ****89.</p>
          </div>
          <input type="text" className="modal-input-glow font-mono text-center text-3xl tracking-[0.5em] py-4" placeholder="------" maxLength="6" required autoFocus />
          <button type="submit" disabled={processing} className="btn-deposit-themed w-full py-3.5 text-base">
            {processing ? 'Verifying...' : 'Submit OTP'}
          </button>
        </form>
      )}

      {step === 'UPI_WAIT' && (
        <div className="space-y-8 text-center py-10">
          <div className="relative w-16 h-16 mx-auto">
            <div className="absolute inset-0 rounded-full border-4 border-t-transparent" style={{ borderColor: 'var(--border-focus)', borderTopColor: 'transparent', animation: 'spin 1s linear infinite' }}></div>
          </div>
          <div>
            <h3 className="text-2xl font-bold mb-2">Awaiting Approval</h3>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Please open your UPI app (GPay, PhonePe, etc.) to approve the payment of <strong style={{ color: 'var(--text-main)' }}>{amount} {wallet.currency}</strong>.</p>
          </div>
        </div>
      )}

      {step === 'SUCCESS' && (
        <div className="space-y-8 text-center py-10">
          <div className="w-24 h-24 rounded-full flex items-center justify-center mx-auto" style={{ background: 'rgba(14, 203, 129, 0.15)', color: 'var(--color-mint)' }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
          </div>
          <div>
            <h3 className="text-3xl font-bold mb-3" style={{ color: 'var(--color-mint)' }}>Deposit Initiated!</h3>
            <p className="text-lg font-semibold mb-2" style={{ color: 'var(--text-main)' }}>
              {amount} {wallet.currency} deposited into Wallet W#{wallet.id}
            </p>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Your deposit command has been sent to the ledger. Your balance will update momentarily.</p>
          </div>
        </div>
      )}

    </Modal>
  );
}
