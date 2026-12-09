// Clean modern Rent-Only Members grid with quiet icon controls
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Edit2, Trash2, Mail, User, Phone, MessageSquare } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Modal from '../ui/Modal';
import SendWhatsAppModal from '../WhatsApp/SendWhatsAppModal';
import { useRentBills } from '../../context/RentBillsContext';
import { useHousehold } from '../../context/HouseholdContext';
import toast from 'react-hot-toast';

const RentBillMembers = () => {
  const { rentBillMembers, addRentBillMember, updateRentBillMember, removeRentBillMember, getMemberRentBills } = useRentBills();
  const { members } = useHousehold();
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showSendMessageModal, setShowSendMessageModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [selectedMembersForMessage, setSelectedMembersForMessage] = useState([]);
  const [loading, setLoading] = useState(false);

  const allMembers = [
    ...members.map((m) => ({ ...m, isRentOnly: false })),
    ...rentBillMembers.map((m) => ({ ...m, isRentOnly: true })),
  ];

  const [formData, setFormData] = useState({
    email: '',
    name: '',
    nickname: '',
    mobileNumber: '',
  });

  const handleAddMember = async (e) => {
    e.preventDefault();

    if (!formData.email || !formData.email.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    if (!formData.name || formData.name.trim() === '') {
      toast.error('Please enter a name');
      return;
    }

    setLoading(true);

    try {
      const memberId = 'rentmember_' + formData.email.replace(/[@.]/g, '_').toLowerCase();

      if (formData.mobileNumber && !/^[\d\s\-\+\(\)]+$/.test(formData.mobileNumber.trim())) {
        toast.error('Please enter a valid phone number');
        setLoading(false);
        return;
      }

      await addRentBillMember({
        uid: memberId,
        email: formData.email,
        name: formData.name,
        nickname: formData.nickname,
        mobileNumber: formData.mobileNumber.trim() || null,
        isRentOnly: true,
      });

      toast.success('Rent-only member added successfully');
      setShowAddModal(false);
      setFormData({ email: '', name: '', nickname: '', mobileNumber: '' });
    } catch (error) {
      toast.error(error.message || 'Failed to add member');
    } finally {
      setLoading(false);
    }
  };

  const handleEditMember = async (e) => {
    e.preventDefault();

    setLoading(true);

    try {
      if (formData.mobileNumber && !/^[\d\s\-\+\(\)]+$/.test(formData.mobileNumber.trim())) {
        toast.error('Please enter a valid phone number');
        setLoading(false);
        return;
      }

      await updateRentBillMember(selectedMember.uid, {
        name: formData.name,
        nickname: formData.nickname,
        mobileNumber: formData.mobileNumber.trim() || null,
      });

      toast.success('Member updated successfully');
      setShowEditModal(false);
      setSelectedMember(null);
      setFormData({ email: '', name: '', nickname: '', mobileNumber: '' });
    } catch (error) {
      toast.error(error.message || 'Failed to update member');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (member) => {
    const memberBills = getMemberRentBills(member.uid);

    if (memberBills.length > 0) {
      const confirmed = window.confirm(
        `This member has ${memberBills.length} bill(s). Removing them will not delete their bills. Continue?`
      );
      if (!confirmed) return;
    } else {
      if (!window.confirm(`Are you sure you want to remove ${member.name}?`)) return;
    }

    try {
      await removeRentBillMember(member.uid);
      toast.success('Member removed successfully');
    } catch (error) {
      toast.error(error.message || 'Failed to remove member');
    }
  };

  const openEditModal = (member) => {
    setSelectedMember(member);
    setFormData({
      email: member.email,
      name: member.name,
      nickname: member.nickname || '',
      mobileNumber: member.mobileNumber || '',
    });
    setShowEditModal(true);
  };

  const handleSendMessage = (member = null) => {
    if (member) {
      setSelectedMembersForMessage([member]);
    } else {
      setSelectedMembersForMessage([]);
    }
    setShowSendMessageModal(true);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Rent-only members</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Roommates tracked only for rent and utility bills
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSendMessage()}
            icon={<MessageSquare size={15} />}
            className="rounded-xl flex-1 sm:flex-none"
          >
            Send Message
          </Button>
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            icon={<UserPlus size={15} />}
            className="rounded-xl flex-1 sm:flex-none"
          >
            Add Member
          </Button>
        </div>
      </div>

      {/* Members Grid */}
      {rentBillMembers.length === 0 ? (
        <div className="rounded-2xl border border-border/70 bg-card p-10 text-center">
          <User size={38} className="mx-auto mb-3 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground mb-1">No rent-only members yet</p>
          <p className="text-xs text-muted-foreground">
            Add members who only need to track and pay rent/bills
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <AnimatePresence>
            {rentBillMembers.map((member, index) => {
              const memberBills = getMemberRentBills(member.uid);
              const unpaidBills = memberBills.filter((b) => b.status === 'unpaid').length;

              return (
                <motion.div
                  key={member.uid}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.18, delay: index * 0.03 }}
                >
                  <div className="rounded-2xl border border-border/70 bg-card p-4 h-full flex flex-col justify-between gap-3 hover:border-border transition-colors">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-sm shrink-0">
                            {(member.name || member.email || 'M')[0].toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-semibold truncate">
                              {member.name}
                              {member.nickname && (
                                <span className="text-xs text-muted-foreground font-normal ml-1.5">
                                  ({member.nickname})
                                </span>
                              )}
                            </h3>
                            <span className="inline-block text-[11px] font-medium text-muted-foreground">
                              Rent only
                            </span>
                          </div>
                        </div>

                        {/* Quiet Top-Right Icon Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          {member.mobileNumber && (
                            <button
                              type="button"
                              onClick={() => handleSendMessage(member)}
                              title="Send WhatsApp message"
                              aria-label={`Message ${member.name}`}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            >
                              <MessageSquare size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            title="Edit member"
                            aria-label={`Edit ${member.name}`}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member)}
                            title="Remove member"
                            aria-label={`Remove ${member.name}`}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-muted-foreground">
                        <p className="flex items-center gap-1.5 break-all">
                          <Mail size={13} className="shrink-0" />
                          <span>{member.email}</span>
                        </p>
                        {member.mobileNumber && (
                          <p className="flex items-center gap-1.5">
                            <Phone size={13} className="shrink-0" />
                            <span>{member.mobileNumber}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-border/50 text-xs tabular-nums text-muted-foreground">
                      <span>
                        <strong className="text-foreground">{memberBills.length}</strong> bills
                      </span>
                      <span>·</span>
                      <span
                        className={
                          unpaidBills > 0 ? 'text-rose-600 dark:text-rose-400 font-medium' : ''
                        }
                      >
                        {unpaidBills} unpaid
                      </span>
                      {member.createdAt?.seconds && (
                        <span className="ml-auto">
                          Added {new Date(member.createdAt.seconds * 1000).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Add Member Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setFormData({ email: '', name: '', nickname: '', mobileNumber: '' });
        }}
        title="Add Rent-Only Member"
        size="md"
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          <div className="bg-muted/50 border border-border/70 rounded-xl p-3.5 text-xs sm:text-sm text-muted-foreground">
            Creates a record for members who only track rent and bills. They don&apos;t need to sign in.
          </div>

          <Input
            label="Email Address"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="member@example.com"
            required
          />

          <Input
            label="Full Name"
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="John Doe"
            required
          />

          <Input
            label="Nickname (Optional)"
            type="text"
            value={formData.nickname}
            onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
            placeholder="Johnny"
          />

          <Input
            label="Mobile Number (Optional)"
            type="tel"
            value={formData.mobileNumber}
            onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
            placeholder="+880 1XXX-XXXXXX or 01XXX-XXXXXX"
            icon={<Phone size={18} />}
          />
          <p className="text-xs text-muted-foreground">
            Used for WhatsApp reminders about bills and payments
          </p>

          <div className="flex gap-2.5 pt-2">
            <Button type="submit" disabled={loading} className="flex-1 rounded-xl">
              {loading ? 'Adding...' : 'Add Member'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowAddModal(false);
                setFormData({ email: '', name: '', nickname: '', mobileNumber: '' });
              }}
              disabled={loading}
              className="rounded-xl"
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setSelectedMember(null);
          setFormData({ email: '', name: '', nickname: '', mobileNumber: '' });
        }}
        title="Edit Member"
        size="md"
      >
        <form onSubmit={handleEditMember} className="space-y-4">
          <Input label="Email Address" type="email" value={formData.email} disabled readOnly />

          <Input
            label="Full Name"
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="John Doe"
            required
          />

          <Input
            label="Nickname (Optional)"
            type="text"
            value={formData.nickname}
            onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
            placeholder="Johnny"
          />

          <Input
            label="Mobile Number (Optional)"
            type="tel"
            value={formData.mobileNumber}
            onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
            placeholder="+880 1XXX-XXXXXX or 01XXX-XXXXXX"
            icon={<Phone size={18} />}
          />
          <p className="text-xs text-muted-foreground">
            Used for WhatsApp reminders about bills and payments
          </p>

          <div className="flex gap-2.5 pt-2">
            <Button type="submit" disabled={loading} className="flex-1 rounded-xl">
              {loading ? 'Updating...' : 'Update Member'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowEditModal(false);
                setSelectedMember(null);
                setFormData({ email: '', name: '', nickname: '', mobileNumber: '' });
              }}
              disabled={loading}
              className="rounded-xl"
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Send WhatsApp Message Modal */}
      <SendWhatsAppModal
        isOpen={showSendMessageModal}
        onClose={() => {
          setShowSendMessageModal(false);
          setSelectedMembersForMessage([]);
        }}
        members={allMembers}
        selectedMembers={selectedMembersForMessage}
      />
    </div>
  );
};

export default RentBillMembers;
