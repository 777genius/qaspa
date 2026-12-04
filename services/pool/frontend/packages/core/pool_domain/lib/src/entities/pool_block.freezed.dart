// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'pool_block.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$PoolBlock {

 int get id; String get hash; String get daaScore; String? get blueScore; String get minerId; String? get workerName; String get reward; String get fees; BlockStatus get status; int get confirmations; String get foundAt; String? get confirmedAt;
/// Create a copy of PoolBlock
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$PoolBlockCopyWith<PoolBlock> get copyWith => _$PoolBlockCopyWithImpl<PoolBlock>(this as PoolBlock, _$identity);

  /// Serializes this PoolBlock to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is PoolBlock&&(identical(other.id, id) || other.id == id)&&(identical(other.hash, hash) || other.hash == hash)&&(identical(other.daaScore, daaScore) || other.daaScore == daaScore)&&(identical(other.blueScore, blueScore) || other.blueScore == blueScore)&&(identical(other.minerId, minerId) || other.minerId == minerId)&&(identical(other.workerName, workerName) || other.workerName == workerName)&&(identical(other.reward, reward) || other.reward == reward)&&(identical(other.fees, fees) || other.fees == fees)&&(identical(other.status, status) || other.status == status)&&(identical(other.confirmations, confirmations) || other.confirmations == confirmations)&&(identical(other.foundAt, foundAt) || other.foundAt == foundAt)&&(identical(other.confirmedAt, confirmedAt) || other.confirmedAt == confirmedAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,id,hash,daaScore,blueScore,minerId,workerName,reward,fees,status,confirmations,foundAt,confirmedAt);

@override
String toString() {
  return 'PoolBlock(id: $id, hash: $hash, daaScore: $daaScore, blueScore: $blueScore, minerId: $minerId, workerName: $workerName, reward: $reward, fees: $fees, status: $status, confirmations: $confirmations, foundAt: $foundAt, confirmedAt: $confirmedAt)';
}


}

/// @nodoc
abstract mixin class $PoolBlockCopyWith<$Res>  {
  factory $PoolBlockCopyWith(PoolBlock value, $Res Function(PoolBlock) _then) = _$PoolBlockCopyWithImpl;
@useResult
$Res call({
 int id, String hash, String daaScore, String? blueScore, String minerId, String? workerName, String reward, String fees, BlockStatus status, int confirmations, String foundAt, String? confirmedAt
});




}
/// @nodoc
class _$PoolBlockCopyWithImpl<$Res>
    implements $PoolBlockCopyWith<$Res> {
  _$PoolBlockCopyWithImpl(this._self, this._then);

  final PoolBlock _self;
  final $Res Function(PoolBlock) _then;

/// Create a copy of PoolBlock
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? id = null,Object? hash = null,Object? daaScore = null,Object? blueScore = freezed,Object? minerId = null,Object? workerName = freezed,Object? reward = null,Object? fees = null,Object? status = null,Object? confirmations = null,Object? foundAt = null,Object? confirmedAt = freezed,}) {
  return _then(_self.copyWith(
id: null == id ? _self.id : id // ignore: cast_nullable_to_non_nullable
as int,hash: null == hash ? _self.hash : hash // ignore: cast_nullable_to_non_nullable
as String,daaScore: null == daaScore ? _self.daaScore : daaScore // ignore: cast_nullable_to_non_nullable
as String,blueScore: freezed == blueScore ? _self.blueScore : blueScore // ignore: cast_nullable_to_non_nullable
as String?,minerId: null == minerId ? _self.minerId : minerId // ignore: cast_nullable_to_non_nullable
as String,workerName: freezed == workerName ? _self.workerName : workerName // ignore: cast_nullable_to_non_nullable
as String?,reward: null == reward ? _self.reward : reward // ignore: cast_nullable_to_non_nullable
as String,fees: null == fees ? _self.fees : fees // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as BlockStatus,confirmations: null == confirmations ? _self.confirmations : confirmations // ignore: cast_nullable_to_non_nullable
as int,foundAt: null == foundAt ? _self.foundAt : foundAt // ignore: cast_nullable_to_non_nullable
as String,confirmedAt: freezed == confirmedAt ? _self.confirmedAt : confirmedAt // ignore: cast_nullable_to_non_nullable
as String?,
  ));
}

}


/// Adds pattern-matching-related methods to [PoolBlock].
extension PoolBlockPatterns on PoolBlock {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _PoolBlock value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _PoolBlock() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _PoolBlock value)  $default,){
final _that = this;
switch (_that) {
case _PoolBlock():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _PoolBlock value)?  $default,){
final _that = this;
switch (_that) {
case _PoolBlock() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( int id,  String hash,  String daaScore,  String? blueScore,  String minerId,  String? workerName,  String reward,  String fees,  BlockStatus status,  int confirmations,  String foundAt,  String? confirmedAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _PoolBlock() when $default != null:
return $default(_that.id,_that.hash,_that.daaScore,_that.blueScore,_that.minerId,_that.workerName,_that.reward,_that.fees,_that.status,_that.confirmations,_that.foundAt,_that.confirmedAt);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( int id,  String hash,  String daaScore,  String? blueScore,  String minerId,  String? workerName,  String reward,  String fees,  BlockStatus status,  int confirmations,  String foundAt,  String? confirmedAt)  $default,) {final _that = this;
switch (_that) {
case _PoolBlock():
return $default(_that.id,_that.hash,_that.daaScore,_that.blueScore,_that.minerId,_that.workerName,_that.reward,_that.fees,_that.status,_that.confirmations,_that.foundAt,_that.confirmedAt);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( int id,  String hash,  String daaScore,  String? blueScore,  String minerId,  String? workerName,  String reward,  String fees,  BlockStatus status,  int confirmations,  String foundAt,  String? confirmedAt)?  $default,) {final _that = this;
switch (_that) {
case _PoolBlock() when $default != null:
return $default(_that.id,_that.hash,_that.daaScore,_that.blueScore,_that.minerId,_that.workerName,_that.reward,_that.fees,_that.status,_that.confirmations,_that.foundAt,_that.confirmedAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _PoolBlock extends PoolBlock {
  const _PoolBlock({required this.id, required this.hash, required this.daaScore, this.blueScore, required this.minerId, this.workerName, required this.reward, required this.fees, required this.status, required this.confirmations, required this.foundAt, this.confirmedAt}): super._();
  factory _PoolBlock.fromJson(Map<String, dynamic> json) => _$PoolBlockFromJson(json);

@override final  int id;
@override final  String hash;
@override final  String daaScore;
@override final  String? blueScore;
@override final  String minerId;
@override final  String? workerName;
@override final  String reward;
@override final  String fees;
@override final  BlockStatus status;
@override final  int confirmations;
@override final  String foundAt;
@override final  String? confirmedAt;

/// Create a copy of PoolBlock
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$PoolBlockCopyWith<_PoolBlock> get copyWith => __$PoolBlockCopyWithImpl<_PoolBlock>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$PoolBlockToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _PoolBlock&&(identical(other.id, id) || other.id == id)&&(identical(other.hash, hash) || other.hash == hash)&&(identical(other.daaScore, daaScore) || other.daaScore == daaScore)&&(identical(other.blueScore, blueScore) || other.blueScore == blueScore)&&(identical(other.minerId, minerId) || other.minerId == minerId)&&(identical(other.workerName, workerName) || other.workerName == workerName)&&(identical(other.reward, reward) || other.reward == reward)&&(identical(other.fees, fees) || other.fees == fees)&&(identical(other.status, status) || other.status == status)&&(identical(other.confirmations, confirmations) || other.confirmations == confirmations)&&(identical(other.foundAt, foundAt) || other.foundAt == foundAt)&&(identical(other.confirmedAt, confirmedAt) || other.confirmedAt == confirmedAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,id,hash,daaScore,blueScore,minerId,workerName,reward,fees,status,confirmations,foundAt,confirmedAt);

@override
String toString() {
  return 'PoolBlock(id: $id, hash: $hash, daaScore: $daaScore, blueScore: $blueScore, minerId: $minerId, workerName: $workerName, reward: $reward, fees: $fees, status: $status, confirmations: $confirmations, foundAt: $foundAt, confirmedAt: $confirmedAt)';
}


}

/// @nodoc
abstract mixin class _$PoolBlockCopyWith<$Res> implements $PoolBlockCopyWith<$Res> {
  factory _$PoolBlockCopyWith(_PoolBlock value, $Res Function(_PoolBlock) _then) = __$PoolBlockCopyWithImpl;
@override @useResult
$Res call({
 int id, String hash, String daaScore, String? blueScore, String minerId, String? workerName, String reward, String fees, BlockStatus status, int confirmations, String foundAt, String? confirmedAt
});




}
/// @nodoc
class __$PoolBlockCopyWithImpl<$Res>
    implements _$PoolBlockCopyWith<$Res> {
  __$PoolBlockCopyWithImpl(this._self, this._then);

  final _PoolBlock _self;
  final $Res Function(_PoolBlock) _then;

/// Create a copy of PoolBlock
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? id = null,Object? hash = null,Object? daaScore = null,Object? blueScore = freezed,Object? minerId = null,Object? workerName = freezed,Object? reward = null,Object? fees = null,Object? status = null,Object? confirmations = null,Object? foundAt = null,Object? confirmedAt = freezed,}) {
  return _then(_PoolBlock(
id: null == id ? _self.id : id // ignore: cast_nullable_to_non_nullable
as int,hash: null == hash ? _self.hash : hash // ignore: cast_nullable_to_non_nullable
as String,daaScore: null == daaScore ? _self.daaScore : daaScore // ignore: cast_nullable_to_non_nullable
as String,blueScore: freezed == blueScore ? _self.blueScore : blueScore // ignore: cast_nullable_to_non_nullable
as String?,minerId: null == minerId ? _self.minerId : minerId // ignore: cast_nullable_to_non_nullable
as String,workerName: freezed == workerName ? _self.workerName : workerName // ignore: cast_nullable_to_non_nullable
as String?,reward: null == reward ? _self.reward : reward // ignore: cast_nullable_to_non_nullable
as String,fees: null == fees ? _self.fees : fees // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as BlockStatus,confirmations: null == confirmations ? _self.confirmations : confirmations // ignore: cast_nullable_to_non_nullable
as int,foundAt: null == foundAt ? _self.foundAt : foundAt // ignore: cast_nullable_to_non_nullable
as String,confirmedAt: freezed == confirmedAt ? _self.confirmedAt : confirmedAt // ignore: cast_nullable_to_non_nullable
as String?,
  ));
}


}

// dart format on
