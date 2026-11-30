import React, { useState } from 'react';
import { RoutinesView } from './RoutinesView';
import { SubTabs } from './ui';
import { WorkoutView } from './WorkoutView';
import { Exercise, GymProfile, JointSubstitution, UserProfile, WorkoutSession, WorkoutTemplate } from '../types/domain';

interface Props {
  active: boolean;
  profile: UserProfile;
  currentWeightKg: number;
  gymProfiles: GymProfile[];
  exercises: Exercise[];
  substitutions: JointSubstitution[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  onSaveSession: (session: WorkoutSession) => Promise<void>;
  onSaveTemplate: (template: WorkoutTemplate) => Promise<void>;
  onAddExercise: (exercise: Exercise) => Promise<void>;
}

type Tab = 'today' | 'routines';

/**
 * Entrenar = "Hoy" (sesión en curso) + "Rutinas" (biblioteca y editor).
 * Ambas quedan montadas: si vas a editar una rutina a mitad de sesión, no pierdes tus series.
 */
export const TrainView: React.FC<Props> = ({ active, templates, onSaveTemplate, ...rest }) => {
  const [tab, setTab] = useState<Tab>('today');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const visible = templates.filter((t) => !t.isDeleted);
  const effectiveId = visible.some((t) => t.id === selectedTemplateId) ? selectedTemplateId : visible[0]?.id ?? '';

  return (
    <div className="space-y-4">
      <SubTabs
        tabs={[
          { id: 'today' as Tab, label: 'Hoy' },
          { id: 'routines' as Tab, label: 'Rutinas' },
        ]}
        active={tab}
        onChange={setTab}
      />
      <div hidden={tab !== 'today'}>
        <WorkoutView
          {...rest}
          templates={templates}
          selectedTemplateId={effectiveId}
          onSelectTemplate={setSelectedTemplateId}
          onUpdateTemplate={onSaveTemplate}
          onAddTemplate={onSaveTemplate}
          active={active && tab === 'today'}
        />
      </div>
      <div hidden={tab !== 'routines'}>
        <RoutinesView
          templates={templates}
          exercises={rest.exercises}
          gymProfiles={rest.gymProfiles}
          onSaveTemplate={onSaveTemplate}
          onAddExercise={rest.onAddExercise}
          onUseTemplate={(id) => {
            setSelectedTemplateId(id);
            setTab('today');
          }}
        />
      </div>
    </div>
  );
};
